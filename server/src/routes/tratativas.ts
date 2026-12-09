import { Router } from 'express'
import { db } from '../db.js'
import { rota } from '../lib/rota.js'
import { requireAuth } from '../middleware/auth.js'
import { assertUnidadeOwnership } from '../lib/autorizacao.js'
import { tratativaFromRow, valeFromRow } from '../lib/mapeamento.js'
import type { ValeStatus } from '../types.js'

export const tratativasRouter = Router()
tratativasRouter.use(requireAuth)

// Registra uma tratativa (troca de status e/ou follow-up) e propaga o novo
// status pra todas as linhas do mapa — mesma lógica de registrarTratativa
// original (src/lib/db.ts), só que 1 transação em vez do LoteEscrita (que
// existia só por causa do limite de 500 ops do writeBatch do Firestore).
tratativasRouter.post('/', rota(async (req, res) => {
  const { mapa, statusNovo, observacao, usuarioEmail } = req.body as {
    mapa: string; statusNovo: ValeStatus; observacao: string; usuarioEmail: string | null
  }

  const linhas = db.prepare('SELECT * FROM vales WHERE mapa = ?').all(mapa) as Parameters<typeof valeFromRow>[0][]
  if (linhas.length > 0) assertUnidadeOwnership(req.caller!, linhas[0].unidade)

  const statusAnterior = linhas[0]?.status ?? 'pendente'
  const unidade = linhas[0]?.unidade ?? ''
  const agora = new Date().toISOString()

  db.exec('BEGIN')
  try {
    db.prepare('UPDATE vales SET status = ? WHERE mapa = ?').run(statusNovo, mapa)
    db.prepare(`
      INSERT INTO tratativas (mapa, unidade, status_anterior, status_novo, observacao, usuario_email, criado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(mapa, unidade, statusAnterior, statusNovo, observacao.trim() || null, usuarioEmail, agora)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  res.json({ ok: true })
}))

tratativasRouter.get('/:mapa', rota(async (req, res) => {
  const rows = db.prepare('SELECT * FROM tratativas WHERE mapa = ? ORDER BY criado_em DESC')
    .all(req.params.mapa) as Parameters<typeof tratativaFromRow>[0][]
  if (rows.length > 0) assertUnidadeOwnership(req.caller!, rows[0].unidade)
  res.json(rows.map(tratativaFromRow))
}))
