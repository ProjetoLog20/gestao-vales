import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { prazoFromRow } from '../lib/mapeamento.js'

export const prazosRouter = Router()
prazosRouter.use(requireAuth)

prazosRouter.get('/', rota(async (_req, res) => {
  const rows = await db.all<Parameters<typeof prazoFromRow>[0]>('SELECT * FROM prazos ORDER BY unidade')
  res.json(rows.map(prazoFromRow))
}))

// unidade é a chave — não existem 2 prazos pra mesma unidade. criado_em fica
// o original (o ON CONFLICT não mexe nele).
prazosRouter.put('/:unidade', requireAdmin, rota(async (req, res) => {
  const prazoDias = Number((req.body as { prazoDias: number }).prazoDias)
  if (!Number.isInteger(prazoDias) || prazoDias < 0) throw new HttpError(400, 'Prazo inválido.')
  const agora = new Date().toISOString()
  await db.run(`
    INSERT INTO prazos (unidade, prazo_dias, criado_em, atualizado_em) VALUES (?, ?, ?, ?)
    ON CONFLICT (unidade) DO UPDATE SET prazo_dias = excluded.prazo_dias, atualizado_em = excluded.atualizado_em
  `, req.params.unidade, prazoDias, agora, agora)
  res.json({ ok: true })
}))

prazosRouter.delete('/:unidade', requireAdmin, rota(async (req, res) => {
  await db.run('DELETE FROM prazos WHERE unidade = ?', req.params.unidade)
  res.json({ ok: true })
}))
