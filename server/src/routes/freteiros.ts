import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { assertPodeUsarUnidade, unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import { freteiroFromRow } from '../lib/mapeamento.js'

export const freteirosRouter = Router()
freteirosRouter.use(requireAuth)

type FreteiroRow = Parameters<typeof freteiroFromRow>[0]

// Dado por unidade — mesmo critério de colaboradores.ts.
freteirosRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  let rows: FreteiroRow[]
  if (unidades != null) {
    const cond = condicaoUnidadeIn(unidades)
    rows = await db.all<FreteiroRow>(`SELECT * FROM freteiros WHERE ${cond.sql} ORDER BY placa`, ...cond.params)
  } else {
    rows = await db.all<FreteiroRow>('SELECT * FROM freteiros ORDER BY placa')
  }
  res.json(rows.map(freteiroFromRow))
}))

// Placa é a chave — cadastrar uma já existente não duplica, mas reatribui a
// unidade. "unidade" só pode cadastrar pra própria unidade, admin escolhe.
// Remoção segue admin-only.
freteirosRouter.post('/', rota(async (req, res) => {
  const body = req.body as { placa?: string; unidade?: string }
  const placa = String(body.placa ?? '').trim().toUpperCase()
  const unidade = String(body.unidade ?? '').trim()
  if (!placa) throw new HttpError(400, 'Placa obrigatória.')
  if (!unidade || !(await db.get('SELECT 1 FROM unidades WHERE nome = ?', unidade))) {
    throw new HttpError(400, 'Selecione uma unidade cadastrada.')
  }
  assertPodeUsarUnidade(req.caller!, unidade, 'Você só pode cadastrar freteiro pra uma das suas unidades.')

  await db.run(`
    INSERT INTO freteiros (placa, unidade, criado_em) VALUES (?, ?, ?)
    ON CONFLICT (placa) DO UPDATE SET unidade = excluded.unidade
  `, placa, unidade, new Date().toISOString())
  res.json({ ok: true })
}))

freteirosRouter.delete('/:placa', requireAdmin, rota(async (req, res) => {
  await db.run('DELETE FROM freteiros WHERE placa = ?', req.params.placa)
  res.json({ ok: true })
}))
