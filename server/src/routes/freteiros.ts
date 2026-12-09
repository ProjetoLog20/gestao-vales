import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import { freteiroFromRow } from '../lib/mapeamento.js'

export const freteirosRouter = Router()
freteirosRouter.use(requireAuth)

function unidadeValida(nome: string): boolean {
  const row = db.prepare('SELECT 1 FROM unidades WHERE nome = ?').get(nome)
  return row != null
}

// Dado por unidade agora (era compartilhado entre todas antes — ver
// comentário em schema.ts) — mesmo critério de colaboradores.ts.
freteirosRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  let rows: unknown[]
  if (unidades != null) {
    const cond = condicaoUnidadeIn(unidades)
    rows = db.prepare(`SELECT * FROM freteiros WHERE ${cond.sql} ORDER BY placa`).all(...cond.params)
  } else {
    rows = db.prepare('SELECT * FROM freteiros ORDER BY placa').all()
  }
  res.json((rows as Parameters<typeof freteiroFromRow>[0][]).map(freteiroFromRow))
}))

// Placa é a chave — cadastrar uma já existente não duplica, mas reatribui a
// unidade (reaproveita o cadastro se a placa mudou de unidade). Liberado pra
// qualquer usuário logado; "unidade" só pode cadastrar pra própria unidade,
// admin escolhe. Remoção segue admin-only.
freteirosRouter.post('/', rota(async (req, res) => {
  const body = req.body as { placa?: string; unidade?: string }
  const placa = String(body.placa ?? '').trim().toUpperCase()
  const unidade = String(body.unidade ?? '').trim()
  if (!placa) throw new HttpError(400, 'Placa obrigatória.')
  if (!unidade || !unidadeValida(unidade)) throw new HttpError(400, 'Selecione uma unidade cadastrada.')
  if (req.caller!.role !== 'admin' && !req.caller!.unidades.includes(unidade)) {
    throw new HttpError(403, 'Você só pode cadastrar freteiro pra uma das suas unidades.')
  }

  db.prepare(`
    INSERT INTO freteiros (placa, unidade, criado_em) VALUES (?, ?, ?)
    ON CONFLICT(placa) DO UPDATE SET unidade = excluded.unidade
  `).run(placa, unidade, new Date().toISOString())
  res.json({ ok: true })
}))

freteirosRouter.delete('/:placa', requireAdmin, rota(async (req, res) => {
  db.prepare('DELETE FROM freteiros WHERE placa = ?').run(req.params.placa)
  res.json({ ok: true })
}))
