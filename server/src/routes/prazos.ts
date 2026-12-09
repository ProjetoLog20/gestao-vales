import { Router } from 'express'
import { db } from '../db.js'
import { rota } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { prazoFromRow } from '../lib/mapeamento.js'

export const prazosRouter = Router()
prazosRouter.use(requireAuth)

prazosRouter.get('/', rota(async (_req, res) => {
  const rows = db.prepare('SELECT * FROM prazos ORDER BY unidade').all() as Parameters<typeof prazoFromRow>[0][]
  res.json(rows.map(prazoFromRow))
}))

// unidade é a chave (e o ID) — não existe 2 prazos pra mesma unidade.
prazosRouter.put('/:unidade', requireAdmin, rota(async (req, res) => {
  const { prazoDias } = req.body as { prazoDias: number }
  const agora = new Date().toISOString()
  const existente = db.prepare('SELECT criado_em FROM prazos WHERE unidade = ?').get(req.params.unidade) as { criado_em: string } | undefined
  db.prepare(`
    INSERT INTO prazos (unidade, prazo_dias, criado_em, atualizado_em) VALUES (?, ?, ?, ?)
    ON CONFLICT(unidade) DO UPDATE SET prazo_dias = excluded.prazo_dias, atualizado_em = excluded.atualizado_em
  `).run(req.params.unidade, prazoDias, existente?.criado_em ?? agora, agora)
  res.json({ ok: true })
}))

prazosRouter.delete('/:unidade', requireAdmin, rota(async (req, res) => {
  db.prepare('DELETE FROM prazos WHERE unidade = ?').run(req.params.unidade)
  res.json({ ok: true })
}))
