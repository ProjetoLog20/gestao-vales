import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth } from '../middleware/auth.js'
import { assertUnidadeOwnership, unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import type { NotaDebitoStatus } from '../types.js'

export const notasDebitoRouter = Router()
notasDebitoRouter.use(requireAuth)

type NotaDebitoRow = {
  titulo: string
  unidade: string
  status: string
  fechada_em: string | null
  usuario_email: string | null
  criado_em: string
  atualizado_em: string
}

// Sem linha em `notas_debito` ainda = 'aberta' (não cria registro pra todo
// título que existe, só quando alguém de fato fecha/reabre). `vencimento`
// vem de fora (vales.data_vencimento), não dessa tabela — ver chamadas.
function paraResumoPadrao(titulo: string, unidade: string, nd: NotaDebitoRow | undefined, vencimento: string | null) {
  return {
    titulo,
    unidade,
    status: (nd?.status ?? 'aberta') as NotaDebitoStatus,
    fechadaEm: nd?.fechada_em ?? null,
    vencimento,
    usuarioEmail: nd?.usuario_email ?? null,
    criadoEm: nd?.criado_em ?? '',
    atualizadoEm: nd?.atualizado_em ?? '',
  }
}

function buscarUnidadeDoTitulo(titulo: string): string | undefined {
  const row = db.prepare('SELECT unidade FROM vales WHERE titulo = ? LIMIT 1').get(titulo) as { unidade: string } | undefined
  return row?.unidade
}

// ── GET /api/notas-debito ────────────────────────────────────────────────
// Lista os títulos existentes (agrupando vales), com quantidade de mapas e
// valor total — GROUP BY titulo já soma só as linhas daquele título; linha
// abonada não tem título, então fica fora sozinha (ver comentário em
// types.ts).
notasDebitoRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  const condicoes = [`titulo IS NOT NULL`, `titulo != ''`]
  const params: (string | number)[] = []
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); condicoes.push(cond.sql); params.push(...cond.params) }
  const where = `WHERE ${condicoes.join(' AND ')}`

  const aggRows = db.prepare(`
    SELECT titulo, unidade, COUNT(DISTINCT mapa) as qtd_mapas, SUM(valor) as valor_total, MIN(data_vencimento) as data_vencimento
    FROM vales ${where}
    GROUP BY titulo, unidade
  `).all(...params) as { titulo: string; unidade: string; qtd_mapas: number; valor_total: number; data_vencimento: string | null }[]

  let ndParams: (string | number)[] = []
  let ndWhere = ''
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); ndWhere = `WHERE ${cond.sql}`; ndParams = cond.params }
  const ndRows = db.prepare(`SELECT * FROM notas_debito ${ndWhere}`).all(...ndParams) as NotaDebitoRow[]
  const ndPorTitulo = new Map(ndRows.map(r => [r.titulo, r]))

  const resumos = aggRows.map(a => ({
    ...paraResumoPadrao(a.titulo, a.unidade, ndPorTitulo.get(a.titulo), a.data_vencimento),
    quantidadeMapas: a.qtd_mapas,
    valorTotal: a.valor_total,
  }))
  resumos.sort((x, y) => x.titulo.localeCompare(y.titulo, undefined, { numeric: true }))
  res.json(resumos)
}))

// ── GET /api/notas-debito/:titulo ────────────────────────────────────────
// Detalhe: mapas que compõem o título. "WHERE titulo = ?" já restringe a
// soma só às linhas desse boleto — se um mapa tem 3 linhas e 1 foi abonada
// (sem título, Ambev não cobrou), só as outras 2 entram no valor somado
// (uma linha de export por mapa, nunca duplicado — ver nd-export.ts no
// front) — pra conferir contra o boleto físico antes de fechar.
notasDebitoRouter.get('/:titulo', rota(async (req, res) => {
  const titulo = req.params.titulo
  const mapaRows = db.prepare(`
    SELECT mapa, MIN(vale) as vale, MIN(placa) as placa, MIN(motorista) as motorista, MIN(data) as data, SUM(valor) as valor_total
    FROM vales WHERE titulo = ?
    GROUP BY mapa ORDER BY mapa
  `).all(titulo) as { mapa: string; vale: string; placa: string; motorista: string; data: string | null; valor_total: number }[]

  if (mapaRows.length === 0) { res.json(null); return }

  const unidade = buscarUnidadeDoTitulo(titulo)!
  assertUnidadeOwnership(req.caller!, unidade)

  const nd = db.prepare('SELECT * FROM notas_debito WHERE titulo = ?').get(titulo) as NotaDebitoRow | undefined
  const { data_vencimento: vencimento } = db.prepare('SELECT MIN(data_vencimento) as data_vencimento FROM vales WHERE titulo = ?')
    .get(titulo) as { data_vencimento: string | null }
  const valorTotal = mapaRows.reduce((soma, m) => soma + m.valor_total, 0)

  res.json({
    notaDebito: {
      ...paraResumoPadrao(titulo, unidade, nd, vencimento),
      quantidadeMapas: mapaRows.length,
      valorTotal,
    },
    mapas: mapaRows.map(m => ({
      mapa: m.mapa, vale: m.vale, placa: m.placa, motorista: m.motorista, data: m.data, valorTotal: m.valor_total,
    })),
  })
}))

// ── PUT /api/notas-debito/:titulo/fechar ─────────────────────────────────
notasDebitoRouter.put('/:titulo/fechar', rota(async (req, res) => {
  const titulo = req.params.titulo
  const unidade = buscarUnidadeDoTitulo(titulo)
  if (!unidade) throw new HttpError(404, 'Título não encontrado.')
  assertUnidadeOwnership(req.caller!, unidade)

  const { usuarioEmail } = req.body as { usuarioEmail: string | null }
  const agora = new Date().toISOString()
  db.prepare(`
    INSERT INTO notas_debito (titulo, unidade, status, fechada_em, usuario_email, criado_em, atualizado_em)
    VALUES (?, ?, 'fechada', ?, ?, ?, ?)
    ON CONFLICT(titulo) DO UPDATE SET
      status = 'fechada', fechada_em = excluded.fechada_em,
      usuario_email = excluded.usuario_email, atualizado_em = excluded.atualizado_em
  `).run(titulo, unidade, agora, usuarioEmail, agora, agora)
  res.json({ ok: true })
}))

// ── PUT /api/notas-debito/:titulo/reabrir ────────────────────────────────
notasDebitoRouter.put('/:titulo/reabrir', rota(async (req, res) => {
  const titulo = req.params.titulo
  const unidade = buscarUnidadeDoTitulo(titulo)
  if (!unidade) throw new HttpError(404, 'Título não encontrado.')
  assertUnidadeOwnership(req.caller!, unidade)

  const { usuarioEmail } = req.body as { usuarioEmail: string | null }
  const agora = new Date().toISOString()
  db.prepare(`
    INSERT INTO notas_debito (titulo, unidade, status, fechada_em, usuario_email, criado_em, atualizado_em)
    VALUES (?, ?, 'aberta', NULL, ?, ?, ?)
    ON CONFLICT(titulo) DO UPDATE SET
      status = 'aberta', fechada_em = NULL,
      usuario_email = excluded.usuario_email, atualizado_em = excluded.atualizado_em
  `).run(titulo, unidade, usuarioEmail, agora, agora)
  res.json({ ok: true })
}))
