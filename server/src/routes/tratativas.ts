import { Router } from 'express'
import { db, transacao } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth } from '../middleware/auth.js'
import { assertUnidadeOwnership } from '../lib/autorizacao.js'
import { tratativaFromRow } from '../lib/mapeamento.js'
import type { ValeStatus } from '../types.js'

export const tratativasRouter = Router()
tratativasRouter.use(requireAuth)

const STATUS: ValeStatus[] = ['pendente', 'em_analise', 'tratado', 'absorvido', 'abono_futuro', 'abonado_ambev']

// Registra uma tratativa (troca de status e/ou follow-up) e propaga o novo
// status pra todas as linhas do mapa, numa transação. O autor é sempre a
// conta logada.
tratativasRouter.post('/', rota(async (req, res) => {
  const { mapa, statusNovo, observacao } = req.body as { mapa: string; statusNovo: ValeStatus; observacao?: string | null }
  if (!STATUS.includes(statusNovo)) throw new HttpError(400, 'Status inválido.')

  await transacao(async t => {
    // FOR UPDATE: duas tratativas simultâneas no mesmo mapa ficam em fila, e
    // o status_anterior gravado é sempre o real.
    const atual = await t.get<{ status: string; unidade: string }>(
      'SELECT status, unidade FROM vales WHERE mapa = ? ORDER BY item_index LIMIT 1 FOR UPDATE', mapa)
    if (!atual) throw new HttpError(404, 'Mapa não encontrado.')
    assertUnidadeOwnership(req.caller!, atual.unidade)

    await t.run('UPDATE vales SET status = ? WHERE mapa = ?', statusNovo, mapa)
    await t.run(`
      INSERT INTO tratativas (mapa, unidade, status_anterior, status_novo, observacao, usuario_email, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, mapa, atual.unidade, atual.status, statusNovo, observacao?.trim() || null, req.caller!.email, new Date().toISOString())
  })

  res.json({ ok: true })
}))

tratativasRouter.get('/:mapa', rota(async (req, res) => {
  const rows = await db.all<Parameters<typeof tratativaFromRow>[0]>(
    'SELECT * FROM tratativas WHERE mapa = ? ORDER BY criado_em DESC', req.params.mapa)
  if (rows.length > 0) assertUnidadeOwnership(req.caller!, rows[0].unidade)
  res.json(rows.map(tratativaFromRow))
}))
