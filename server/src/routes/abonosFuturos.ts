import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth } from '../middleware/auth.js'
import { assertUnidadeOwnership, unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import { abonoFuturoFromRow, abonoFuturoRecuperacaoFromRow } from '../lib/mapeamento.js'
import type { AbonoFuturoResumo } from '../types.js'

export const abonosFuturosRouter = Router()
abonosFuturosRouter.use(requireAuth)

type AbonoFuturoRow = Parameters<typeof abonoFuturoFromRow>[0]
type RecuperacaoRow = Parameters<typeof abonoFuturoRecuperacaoFromRow>[0]

// Sempre o registro mais recente pro mapa (se foi encerrado e reclassificado
// de novo depois, é um novo ciclo de recuperação) — ver nota em schema.ts.
function buscarAbonoFuturoPorMapa(mapa: string): AbonoFuturoRow | undefined {
  return db.prepare('SELECT * FROM abonos_futuros WHERE mapa = ? ORDER BY criado_em DESC LIMIT 1')
    .get(mapa) as AbonoFuturoRow | undefined
}

function exigirAbonoFuturoPorMapa(mapa: string): AbonoFuturoRow {
  const af = buscarAbonoFuturoPorMapa(mapa)
  if (!af) throw new HttpError(404, 'Não existe abono futuro para esse mapa.')
  return af
}

function somaRecuperacoes(abonoFuturoId: number): number {
  const row = db.prepare('SELECT COALESCE(SUM(valor), 0) as total FROM abono_futuro_recuperacoes WHERE abono_futuro_id = ?')
    .get(abonoFuturoId) as { total: number }
  return row.total
}

function paraResumo(af: AbonoFuturoRow): AbonoFuturoResumo {
  const valorRecuperado = somaRecuperacoes(af.id)
  const valeInfo = db.prepare('SELECT vale, placa, motorista, data FROM vales WHERE mapa = ? ORDER BY item_index LIMIT 1')
    .get(af.mapa) as { vale: string; placa: string; motorista: string; data: string | null } | undefined
  return {
    ...abonoFuturoFromRow(af),
    vale: valeInfo?.vale ?? null,
    placa: valeInfo?.placa ?? null,
    motorista: valeInfo?.motorista ?? null,
    data: valeInfo?.data ?? null,
    valorRecuperado,
    saldoPendente: af.valor_indevido - valorRecuperado,
  }
}

// ── GET /api/abonos-futuros ───────────────────────────────────────────────
// ?status=todos mostra também os encerrados; padrão é só os em aberto (dá
// pra acompanhar o que ainda falta recuperar sem o ruído do que já fechou).
abonosFuturosRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  const verTodos = req.query.status === 'todos'

  const condicoes: string[] = []
  const params: (string | number)[] = []
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); condicoes.push(cond.sql); params.push(...cond.params) }
  if (!verTodos) condicoes.push(`status = 'aberto'`)
  const where = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : ''
  const rows = db.prepare(`SELECT * FROM abonos_futuros ${where} ORDER BY criado_em DESC`).all(...params) as AbonoFuturoRow[]

  res.json(rows.map(paraResumo))
}))

// ── GET /api/abonos-futuros/mapa/:mapa ───────────────────────────────────
// Usado tanto pelo resumo compacto na tratativa (TratativaPanel.tsx) quanto
// pelo painel de detalhe da tela Abono Futuro. `null` quando o mapa nunca
// foi classificado assim.
abonosFuturosRouter.get('/mapa/:mapa', rota(async (req, res) => {
  const af = buscarAbonoFuturoPorMapa(req.params.mapa)
  if (!af) { res.json(null); return }
  assertUnidadeOwnership(req.caller!, af.unidade)
  const recRows = db.prepare('SELECT * FROM abono_futuro_recuperacoes WHERE abono_futuro_id = ? ORDER BY data DESC, criado_em DESC')
    .all(af.id) as RecuperacaoRow[]
  res.json({ abono: paraResumo(af), recuperacoes: recRows.map(abonoFuturoRecuperacaoFromRow) })
}))

// ── POST /api/abonos-futuros ──────────────────────────────────────────────
// Disparado ao escolher "Abono Futuro" na tratativa (ver TratativaPanel.tsx).
// Idempotente: se já existe um aberto pro mapa, devolve esse em vez de
// duplicar (reclassificar o mesmo mapa não deveria resetar o saldo).
abonosFuturosRouter.post('/', rota(async (req, res) => {
  const { mapa, valorIndevido, observacao, usuarioEmail } = req.body as {
    mapa: string; valorIndevido: number; observacao: string | null; usuarioEmail: string | null
  }
  const valeInfo = db.prepare('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1').get(mapa) as { unidade: string } | undefined
  if (!valeInfo) throw new HttpError(404, 'Mapa não encontrado.')
  assertUnidadeOwnership(req.caller!, valeInfo.unidade)

  const existenteAberto = db.prepare(`SELECT * FROM abonos_futuros WHERE mapa = ? AND status = 'aberto' ORDER BY criado_em DESC LIMIT 1`)
    .get(mapa) as AbonoFuturoRow | undefined
  if (existenteAberto) { res.json(paraResumo(existenteAberto)); return }

  const agora = new Date().toISOString()
  const info = db.prepare(`
    INSERT INTO abonos_futuros (mapa, unidade, valor_indevido, status, observacao, usuario_email, criado_em, atualizado_em)
    VALUES (?, ?, ?, 'aberto', ?, ?, ?, ?)
  `).run(mapa, valeInfo.unidade, valorIndevido, observacao, usuarioEmail, agora, agora)
  const novo = db.prepare('SELECT * FROM abonos_futuros WHERE id = ?').get(Number(info.lastInsertRowid)) as AbonoFuturoRow
  res.json(paraResumo(novo))
}))

// ── PATCH /api/abonos-futuros/mapa/:mapa ─────────────────────────────────
// Corrige valor indevido/observação (ex.: só parte do mapa era indevida).
abonosFuturosRouter.patch('/mapa/:mapa', rota(async (req, res) => {
  const af = exigirAbonoFuturoPorMapa(req.params.mapa)
  assertUnidadeOwnership(req.caller!, af.unidade)
  const { valorIndevido, observacao } = req.body as { valorIndevido?: number; observacao?: string | null }
  const agora = new Date().toISOString()
  if (valorIndevido != null) db.prepare('UPDATE abonos_futuros SET valor_indevido = ?, atualizado_em = ? WHERE id = ?').run(valorIndevido, agora, af.id)
  if (observacao !== undefined) db.prepare('UPDATE abonos_futuros SET observacao = ?, atualizado_em = ? WHERE id = ?').run(observacao, agora, af.id)
  res.json({ ok: true })
}))

// ── POST /api/abonos-futuros/mapa/:mapa/recuperacoes ─────────────────────
// Só conta como recuperado com evidência registrada aqui — nunca só por
// promessa de resolução da Ambev (ver spec/conversa que originou isso).
abonosFuturosRouter.post('/mapa/:mapa/recuperacoes', rota(async (req, res) => {
  const af = exigirAbonoFuturoPorMapa(req.params.mapa)
  assertUnidadeOwnership(req.caller!, af.unidade)
  const { valor, data, descricao, usuarioEmail } = req.body as {
    valor: number; data: string; descricao: string | null; usuarioEmail: string | null
  }
  const agora = new Date().toISOString()
  db.prepare(`
    INSERT INTO abono_futuro_recuperacoes (abono_futuro_id, valor, data, descricao, usuario_email, criado_em)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(af.id, valor, data, descricao, usuarioEmail, agora)
  db.prepare('UPDATE abonos_futuros SET atualizado_em = ? WHERE id = ?').run(agora, af.id)
  res.json({ ok: true })
}))

// ── DELETE /api/abonos-futuros/mapa/:mapa/recuperacoes/:recId ───────────
abonosFuturosRouter.delete('/mapa/:mapa/recuperacoes/:recId', rota(async (req, res) => {
  const af = exigirAbonoFuturoPorMapa(req.params.mapa)
  assertUnidadeOwnership(req.caller!, af.unidade)
  db.prepare('DELETE FROM abono_futuro_recuperacoes WHERE id = ? AND abono_futuro_id = ?').run(Number(req.params.recId), af.id)
  res.json({ ok: true })
}))

// ── PUT /api/abonos-futuros/mapa/:mapa/encerrar ──────────────────────────
abonosFuturosRouter.put('/mapa/:mapa/encerrar', rota(async (req, res) => {
  const af = exigirAbonoFuturoPorMapa(req.params.mapa)
  assertUnidadeOwnership(req.caller!, af.unidade)
  db.prepare(`UPDATE abonos_futuros SET status = 'encerrado', atualizado_em = ? WHERE id = ?`).run(new Date().toISOString(), af.id)
  res.json({ ok: true })
}))

// ── PUT /api/abonos-futuros/mapa/:mapa/reabrir ───────────────────────────
abonosFuturosRouter.put('/mapa/:mapa/reabrir', rota(async (req, res) => {
  const af = exigirAbonoFuturoPorMapa(req.params.mapa)
  assertUnidadeOwnership(req.caller!, af.unidade)
  db.prepare(`UPDATE abonos_futuros SET status = 'aberto', atualizado_em = ? WHERE id = ?`).run(new Date().toISOString(), af.id)
  res.json({ ok: true })
}))

// ── DELETE /api/abonos-futuros/mapa/:mapa ────────────────────────────────
// Apaga o registro por completo (diferente de "encerrar", que só marca como
// resolvido) — pra corrigir quando o mapa foi classificado como Abono Futuro
// por engano. Não apaga o vale em si, só o registro de abono/recuperações
// (cascade via FK, ver schema.ts).
abonosFuturosRouter.delete('/mapa/:mapa', rota(async (req, res) => {
  const af = exigirAbonoFuturoPorMapa(req.params.mapa)
  assertUnidadeOwnership(req.caller!, af.unidade)
  db.prepare('DELETE FROM abonos_futuros WHERE id = ?').run(af.id)
  res.json({ ok: true })
}))
