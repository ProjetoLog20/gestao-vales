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
// de novo depois, é um novo ciclo de recuperação). "mapa" sozinho pode
// coincidir entre unidades diferentes (número vem do Ambev/Promax) —
// "unidade" é sempre exigida aqui, nunca inferida só pelo primeiro registro
// que bater o mapa.
async function buscarAbonoFuturoPorMapa(mapa: string, unidade: string): Promise<AbonoFuturoRow | undefined> {
  return db.get<AbonoFuturoRow>('SELECT * FROM abonos_futuros WHERE mapa = ? AND unidade = ? ORDER BY criado_em DESC LIMIT 1', mapa, unidade)
}

async function exigirAbonoFuturoPorMapa(mapa: string, unidade: string): Promise<AbonoFuturoRow> {
  const af = await buscarAbonoFuturoPorMapa(mapa, unidade)
  if (!af) throw new HttpError(404, 'Não existe abono futuro para esse mapa.')
  return af
}

function exigirUnidade(valor: unknown): string {
  if (!valor || typeof valor !== 'string') throw new HttpError(400, 'Informe a unidade do mapa.')
  return valor
}

async function paraResumo(af: AbonoFuturoRow): Promise<AbonoFuturoResumo> {
  const soma = await db.get<{ total: number }>(
    'SELECT ROUND(COALESCE(SUM(valor), 0)::numeric, 2) as total FROM abono_futuro_recuperacoes WHERE abono_futuro_id = ?', af.id)
  const valorRecuperado = soma?.total ?? 0
  const valeInfo = await db.get<{ vale: string; placa: string; motorista: string; data: string | null }>(
    'SELECT vale, placa, motorista, data FROM vales WHERE mapa = ? AND unidade = ? ORDER BY item_index LIMIT 1', af.mapa, af.unidade)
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
// ?status=todos mostra também os encerrados; padrão é só os em aberto.
abonosFuturosRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  const verTodos = req.query.status === 'todos'

  const condicoes: string[] = []
  const params: string[] = []
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); condicoes.push(cond.sql); params.push(...cond.params) }
  if (!verTodos) condicoes.push(`status = 'aberto'`)
  const where = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : ''
  const rows = await db.all<AbonoFuturoRow>(`SELECT * FROM abonos_futuros ${where} ORDER BY criado_em DESC`, ...params)

  res.json(await Promise.all(rows.map(paraResumo)))
}))

// ── GET /api/abonos-futuros/mapa/:mapa ───────────────────────────────────
// `null` quando o mapa nunca foi classificado assim.
abonosFuturosRouter.get('/mapa/:mapa', rota(async (req, res) => {
  const unidade = exigirUnidade(req.query.unidade)
  assertUnidadeOwnership(req.caller!, unidade)
  const af = await buscarAbonoFuturoPorMapa(req.params.mapa, unidade)
  if (!af) { res.json(null); return }
  const recRows = await db.all<RecuperacaoRow>(
    'SELECT * FROM abono_futuro_recuperacoes WHERE abono_futuro_id = ? ORDER BY data DESC, criado_em DESC', af.id)
  res.json({ abono: await paraResumo(af), recuperacoes: recRows.map(abonoFuturoRecuperacaoFromRow) })
}))

// ── POST /api/abonos-futuros ──────────────────────────────────────────────
// Disparado ao escolher "Abono Futuro" na tratativa. Idempotente: se já
// existe um aberto pro mapa, devolve esse em vez de duplicar.
abonosFuturosRouter.post('/', rota(async (req, res) => {
  const { mapa, unidade, valorIndevido, observacao } = req.body as {
    mapa: string; unidade: string; valorIndevido: number; observacao: string | null
  }
  if (!unidade) throw new HttpError(400, 'Informe a unidade do mapa.')
  assertUnidadeOwnership(req.caller!, unidade)
  const valeInfo = await db.get('SELECT 1 FROM vales WHERE mapa = ? AND unidade = ?', mapa, unidade)
  if (!valeInfo) throw new HttpError(404, 'Mapa não encontrado.')

  const existenteAberto = await db.get<AbonoFuturoRow>(
    `SELECT * FROM abonos_futuros WHERE mapa = ? AND unidade = ? AND status = 'aberto' ORDER BY criado_em DESC LIMIT 1`, mapa, unidade)
  if (existenteAberto) { res.json(await paraResumo(existenteAberto)); return }

  const agora = new Date().toISOString()
  const novo = await db.get<AbonoFuturoRow>(`
    INSERT INTO abonos_futuros (mapa, unidade, valor_indevido, status, observacao, usuario_email, criado_em, atualizado_em)
    VALUES (?, ?, ?, 'aberto', ?, ?, ?, ?)
    RETURNING *
  `, mapa, unidade, valorIndevido, observacao, req.caller!.email, agora, agora)
  res.json(await paraResumo(novo!))
}))

// ── PATCH /api/abonos-futuros/mapa/:mapa ─────────────────────────────────
// Corrige valor indevido/observação (ex.: só parte do mapa era indevida).
abonosFuturosRouter.patch('/mapa/:mapa', rota(async (req, res) => {
  const { valorIndevido, observacao, unidade } = req.body as { valorIndevido?: number; observacao?: string | null; unidade: string }
  assertUnidadeOwnership(req.caller!, exigirUnidade(unidade))
  const af = await exigirAbonoFuturoPorMapa(req.params.mapa, unidade)
  const agora = new Date().toISOString()
  if (valorIndevido != null) await db.run('UPDATE abonos_futuros SET valor_indevido = ?, atualizado_em = ? WHERE id = ?', valorIndevido, agora, af.id)
  if (observacao !== undefined) await db.run('UPDATE abonos_futuros SET observacao = ?, atualizado_em = ? WHERE id = ?', observacao, agora, af.id)
  res.json({ ok: true })
}))

// ── POST /api/abonos-futuros/mapa/:mapa/recuperacoes ─────────────────────
// Só conta como recuperado com evidência registrada aqui.
abonosFuturosRouter.post('/mapa/:mapa/recuperacoes', rota(async (req, res) => {
  const { valor, data, descricao, unidade } = req.body as { valor: number; data: string; descricao: string | null; unidade: string }
  assertUnidadeOwnership(req.caller!, exigirUnidade(unidade))
  const af = await exigirAbonoFuturoPorMapa(req.params.mapa, unidade)
  const agora = new Date().toISOString()
  await db.run(`
    INSERT INTO abono_futuro_recuperacoes (abono_futuro_id, valor, data, descricao, usuario_email, criado_em)
    VALUES (?, ?, ?, ?, ?, ?)
  `, af.id, valor, data, descricao, req.caller!.email, agora)
  await db.run('UPDATE abonos_futuros SET atualizado_em = ? WHERE id = ?', agora, af.id)
  res.json({ ok: true })
}))

// ── DELETE /api/abonos-futuros/mapa/:mapa/recuperacoes/:recId ───────────
abonosFuturosRouter.delete('/mapa/:mapa/recuperacoes/:recId', rota(async (req, res) => {
  const unidade = exigirUnidade(req.query.unidade)
  assertUnidadeOwnership(req.caller!, unidade)
  const af = await exigirAbonoFuturoPorMapa(req.params.mapa, unidade)
  const recId = Number(req.params.recId)
  if (!Number.isInteger(recId)) throw new HttpError(400, 'Recuperação inválida.')
  await db.run('DELETE FROM abono_futuro_recuperacoes WHERE id = ? AND abono_futuro_id = ?', recId, af.id)
  res.json({ ok: true })
}))

// ── PUT /api/abonos-futuros/mapa/:mapa/encerrar ──────────────────────────
abonosFuturosRouter.put('/mapa/:mapa/encerrar', rota(async (req, res) => {
  const { unidade } = req.body as { unidade: string }
  assertUnidadeOwnership(req.caller!, exigirUnidade(unidade))
  const af = await exigirAbonoFuturoPorMapa(req.params.mapa, unidade)
  await db.run(`UPDATE abonos_futuros SET status = 'encerrado', atualizado_em = ? WHERE id = ?`, new Date().toISOString(), af.id)
  res.json({ ok: true })
}))

// ── PUT /api/abonos-futuros/mapa/:mapa/reabrir ───────────────────────────
abonosFuturosRouter.put('/mapa/:mapa/reabrir', rota(async (req, res) => {
  const { unidade } = req.body as { unidade: string }
  assertUnidadeOwnership(req.caller!, exigirUnidade(unidade))
  const af = await exigirAbonoFuturoPorMapa(req.params.mapa, unidade)
  await db.run(`UPDATE abonos_futuros SET status = 'aberto', atualizado_em = ? WHERE id = ?`, new Date().toISOString(), af.id)
  res.json({ ok: true })
}))

// ── DELETE /api/abonos-futuros/mapa/:mapa ────────────────────────────────
// Apaga o registro por completo (classificado como Abono Futuro por engano).
// Não apaga o vale, só o abono e as recuperações (cascata via FK).
abonosFuturosRouter.delete('/mapa/:mapa', rota(async (req, res) => {
  const unidade = exigirUnidade(req.query.unidade)
  assertUnidadeOwnership(req.caller!, unidade)
  const af = await exigirAbonoFuturoPorMapa(req.params.mapa, unidade)
  await db.run('DELETE FROM abonos_futuros WHERE id = ?', af.id)
  res.json({ ok: true })
}))
