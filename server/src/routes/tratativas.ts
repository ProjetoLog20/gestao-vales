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
// conta logada. "mapa" sozinho pode coincidir entre unidades diferentes
// (número vem do Ambev/Promax) — "unidade" é sempre exigida, nunca inferida
// só pela primeira linha que bater o mapa.
tratativasRouter.post('/', rota(async (req, res) => {
  const { mapa, unidade, statusNovo, observacao } = req.body as {
    mapa: string; unidade: string; statusNovo: ValeStatus; observacao?: string | null
  }
  if (!STATUS.includes(statusNovo)) throw new HttpError(400, 'Status inválido.')
  if (!unidade) throw new HttpError(400, 'Informe a unidade do mapa.')
  assertUnidadeOwnership(req.caller!, unidade)

  await transacao(async t => {
    // FOR UPDATE: duas tratativas simultâneas no mesmo mapa ficam em fila, e
    // o status_anterior gravado é sempre o real.
    const atual = await t.get<{ status: string }>(
      'SELECT status FROM vales WHERE mapa = ? AND unidade = ? ORDER BY item_index LIMIT 1 FOR UPDATE', mapa, unidade)
    if (!atual) throw new HttpError(404, 'Mapa não encontrado.')
    const statusAnterior = atual.status

    await t.run('UPDATE vales SET status = ? WHERE mapa = ? AND unidade = ?', statusNovo, mapa, unidade)
    await t.run(`
      INSERT INTO tratativas (mapa, unidade, status_anterior, status_novo, observacao, usuario_email, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, mapa, unidade, statusAnterior, statusNovo, observacao?.trim() || null, req.caller!.email, new Date().toISOString())
  })

  res.json({ ok: true })
}))

tratativasRouter.get('/:mapa', rota(async (req, res) => {
  const unidade = req.query.unidade as string | undefined
  if (!unidade) throw new HttpError(400, 'Informe a unidade do mapa.')
  assertUnidadeOwnership(req.caller!, unidade)
  const rows = await db.all<Parameters<typeof tratativaFromRow>[0]>(
    'SELECT * FROM tratativas WHERE mapa = ? AND unidade = ? ORDER BY criado_em DESC', req.params.mapa, unidade)
  res.json(rows.map(tratativaFromRow))
}))
