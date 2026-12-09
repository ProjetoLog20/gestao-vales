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

// Sem linha em `notas_debito` ainda = 'aberta'. `vencimento` vem de
// vales.data_vencimento, não dessa tabela.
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

async function buscarUnidadeDoTitulo(titulo: string): Promise<string | undefined> {
  const row = await db.get<{ unidade: string }>('SELECT unidade FROM vales WHERE titulo = ? LIMIT 1', titulo)
  return row?.unidade
}

// ── GET /api/notas-debito ────────────────────────────────────────────────
// Lista os títulos existentes com quantidade de mapas e valor total — linha
// abonada não tem título, então fica fora da soma sozinha.
notasDebitoRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  const condicoes = [`titulo IS NOT NULL`, `titulo != ''`]
  const params: string[] = []
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); condicoes.push(cond.sql); params.push(...cond.params) }
  const where = `WHERE ${condicoes.join(' AND ')}`

  const aggRows = await db.all<{ titulo: string; unidade: string; qtd_mapas: number; valor_total: number; data_vencimento: string | null }>(`
    SELECT titulo, unidade, COUNT(DISTINCT mapa) as qtd_mapas, ROUND(SUM(valor)::numeric, 2) as valor_total, MIN(data_vencimento) as data_vencimento
    FROM vales ${where}
    GROUP BY titulo, unidade
  `, ...params)

  let ndParams: string[] = []
  let ndWhere = ''
  if (unidades != null) { const cond = condicaoUnidadeIn(unidades); ndWhere = `WHERE ${cond.sql}`; ndParams = cond.params }
  const ndRows = await db.all<NotaDebitoRow>(`SELECT * FROM notas_debito ${ndWhere}`, ...ndParams)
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
// Mapas que compõem o título, somando só as linhas desse boleto — pra
// conferir contra o boleto físico antes de fechar.
notasDebitoRouter.get('/:titulo', rota(async (req, res) => {
  const titulo = req.params.titulo
  const mapaRows = await db.all<{ mapa: string; vale: string; placa: string; motorista: string; data: string | null; valor_total: number }>(`
    SELECT mapa, MIN(vale) as vale, MIN(placa) as placa, MIN(motorista) as motorista, MIN(data) as data, ROUND(SUM(valor)::numeric, 2) as valor_total
    FROM vales WHERE titulo = ?
    GROUP BY mapa ORDER BY mapa
  `, titulo)

  if (mapaRows.length === 0) { res.json(null); return }

  const unidade = (await buscarUnidadeDoTitulo(titulo))!
  assertUnidadeOwnership(req.caller!, unidade)

  const nd = await db.get<NotaDebitoRow>('SELECT * FROM notas_debito WHERE titulo = ?', titulo)
  const venc = await db.get<{ data_vencimento: string | null }>('SELECT MIN(data_vencimento) as data_vencimento FROM vales WHERE titulo = ?', titulo)
  const valorTotal = Math.round(mapaRows.reduce((soma, m) => soma + m.valor_total, 0) * 100) / 100

  res.json({
    notaDebito: {
      ...paraResumoPadrao(titulo, unidade, nd, venc?.data_vencimento ?? null),
      quantidadeMapas: mapaRows.length,
      valorTotal,
    },
    mapas: mapaRows.map(m => ({
      mapa: m.mapa, vale: m.vale, placa: m.placa, motorista: m.motorista, data: m.data, valorTotal: m.valor_total,
    })),
  })
}))

async function exigirTituloDoCaller(titulo: string, caller: Parameters<typeof assertUnidadeOwnership>[0]): Promise<string> {
  const unidade = await buscarUnidadeDoTitulo(titulo)
  if (!unidade) throw new HttpError(404, 'Título não encontrado.')
  assertUnidadeOwnership(caller, unidade)
  return unidade
}

// ── PUT /api/notas-debito/:titulo/fechar ─────────────────────────────────
notasDebitoRouter.put('/:titulo/fechar', rota(async (req, res) => {
  const titulo = req.params.titulo
  const unidade = await exigirTituloDoCaller(titulo, req.caller!)
  const agora = new Date().toISOString()
  await db.run(`
    INSERT INTO notas_debito (titulo, unidade, status, fechada_em, usuario_email, criado_em, atualizado_em)
    VALUES (?, ?, 'fechada', ?, ?, ?, ?)
    ON CONFLICT (titulo) DO UPDATE SET
      status = 'fechada', fechada_em = excluded.fechada_em,
      usuario_email = excluded.usuario_email, atualizado_em = excluded.atualizado_em
  `, titulo, unidade, agora, req.caller!.email, agora, agora)
  res.json({ ok: true })
}))

// ── PUT /api/notas-debito/:titulo/reabrir ────────────────────────────────
notasDebitoRouter.put('/:titulo/reabrir', rota(async (req, res) => {
  const titulo = req.params.titulo
  const unidade = await exigirTituloDoCaller(titulo, req.caller!)
  const agora = new Date().toISOString()
  await db.run(`
    INSERT INTO notas_debito (titulo, unidade, status, fechada_em, usuario_email, criado_em, atualizado_em)
    VALUES (?, ?, 'aberta', NULL, ?, ?, ?)
    ON CONFLICT (titulo) DO UPDATE SET
      status = 'aberta', fechada_em = NULL,
      usuario_email = excluded.usuario_email, atualizado_em = excluded.atualizado_em
  `, titulo, unidade, req.caller!.email, agora, agora)
  res.json({ ok: true })
}))
