import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import { colaboradorFromRow } from '../lib/mapeamento.js'
import type { ParsedColaborador } from '../types.js'

export const colaboradoresRouter = Router()
colaboradoresRouter.use(requireAuth)

function unidadeValida(nome: string): boolean {
  const row = db.prepare('SELECT 1 FROM unidades WHERE nome = ?').get(nome)
  return row != null
}

// Dado por unidade agora (era compartilhado entre todas antes — ver
// comentário em schema.ts): "unidade" só enxerga o próprio cadastro, admin
// enxerga tudo. Registro com unidade NULL (de antes dessa mudança) só
// aparece pro admin, até ser reimportado vinculado a uma unidade.
colaboradoresRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  let rows: unknown[]
  if (unidades != null) {
    const cond = condicaoUnidadeIn(unidades)
    rows = db.prepare(`SELECT * FROM colaboradores WHERE ${cond.sql} ORDER BY nome`).all(...cond.params)
  } else {
    rows = db.prepare('SELECT * FROM colaboradores ORDER BY nome').all()
  }
  res.json((rows as Parameters<typeof colaboradorFromRow>[0][]).map(colaboradorFromRow))
}))

// Importa/atualiza casando pela matrícula — mesmo espírito do importVales:
// quem já existe tem os 6 campos substituídos, preserva criado_em original.
// Liberado pra qualquer usuário logado; "unidade" só pode importar pra
// própria unidade, admin escolhe (mesmo padrão de POST /api/vales/import).
colaboradoresRouter.post('/import', rota(async (req, res) => {
  const { linhas, unidade } = req.body as { linhas: ParsedColaborador[]; unidade: string }
  if (!unidade || !unidadeValida(unidade)) throw new HttpError(400, 'Selecione uma unidade cadastrada.')
  if (req.caller!.role !== 'admin' && !req.caller!.unidades.includes(unidade)) {
    throw new HttpError(403, 'Você só pode importar pra uma das suas unidades.')
  }

  const agora = new Date().toISOString()
  let novos = 0
  let atualizados = 0

  db.exec('BEGIN')
  try {
    const existente = db.prepare('SELECT criado_em FROM colaboradores WHERE matricula = ?')
    const upsert = db.prepare(`
      INSERT INTO colaboradores (matricula, unidade, status, promax, nome, filial, funcao, criado_em, atualizado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(matricula) DO UPDATE SET
        unidade = excluded.unidade, status = excluded.status, promax = excluded.promax, nome = excluded.nome,
        filial = excluded.filial, funcao = excluded.funcao, atualizado_em = excluded.atualizado_em
    `)
    for (const l of linhas) {
      const ja = existente.get(l.matricula) as { criado_em: string } | undefined
      upsert.run(l.matricula, unidade, l.status, l.promax, l.nome, l.filial, l.funcao, ja?.criado_em ?? agora, agora)
      ja ? atualizados++ : novos++
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  res.json({ totalLinhas: linhas.length, novos, atualizados })
}))

colaboradoresRouter.patch('/:matricula', requireAdmin, rota(async (req, res) => {
  const patch = req.body as Partial<{ status: string; promax: string; nome: string; filial: string; funcao: string }>
  const colunas = Object.keys(patch)
  if (colunas.length > 0) {
    const sql = `UPDATE colaboradores SET ${colunas.map(c => `${c} = ?`).join(', ')}, atualizado_em = ? WHERE matricula = ?`
    db.prepare(sql).run(...Object.values(patch), new Date().toISOString(), req.params.matricula)
  }
  res.json({ ok: true })
}))

colaboradoresRouter.delete('/:matricula', requireAdmin, rota(async (req, res) => {
  db.prepare('DELETE FROM colaboradores WHERE matricula = ?').run(req.params.matricula)
  res.json({ ok: true })
}))
