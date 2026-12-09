import { Router } from 'express'
import { db, transacao } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { assertPodeUsarUnidade, unidadeParaFiltro, condicaoUnidadeIn } from '../lib/autorizacao.js'
import { colaboradorFromRow } from '../lib/mapeamento.js'
import type { ParsedColaborador } from '../types.js'

export const colaboradoresRouter = Router()
colaboradoresRouter.use(requireAuth)

type ColaboradorRow = Parameters<typeof colaboradorFromRow>[0]

// Campos que o admin pode editar — lista fechada: o nome da coluna vem
// daqui, nunca do corpo da requisição (evita injeção de SQL).
const CAMPOS_EDITAVEIS = ['status', 'promax', 'nome', 'filial', 'funcao'] as const

async function unidadeValida(nome: string): Promise<boolean> {
  return (await db.get('SELECT 1 FROM unidades WHERE nome = ?', nome)) != null
}

// Dado por unidade: "unidade" só enxerga o próprio cadastro, admin enxerga
// tudo. Registro com unidade NULL (antigo) só aparece pro admin.
colaboradoresRouter.get('/', rota(async (req, res) => {
  const unidades = unidadeParaFiltro(req.caller!)
  let rows: ColaboradorRow[]
  if (unidades != null) {
    const cond = condicaoUnidadeIn(unidades)
    rows = await db.all<ColaboradorRow>(`SELECT * FROM colaboradores WHERE ${cond.sql} ORDER BY nome`, ...cond.params)
  } else {
    rows = await db.all<ColaboradorRow>('SELECT * FROM colaboradores ORDER BY nome')
  }
  res.json(rows.map(colaboradorFromRow))
}))

// Importa/atualiza casando pela matrícula: quem já existe tem os campos
// substituídos e preserva criado_em original. "unidade" só pode importar pra
// própria unidade, admin escolhe.
colaboradoresRouter.post('/import', rota(async (req, res) => {
  const { linhas, unidade } = req.body as { linhas: ParsedColaborador[]; unidade: string }
  if (!Array.isArray(linhas)) throw new HttpError(400, 'Planilha sem linhas.')
  if (!unidade || !(await unidadeValida(unidade))) throw new HttpError(400, 'Selecione uma unidade cadastrada.')
  assertPodeUsarUnidade(req.caller!, unidade, 'Você só pode importar pra uma das suas unidades.')

  const agora = new Date().toISOString()
  const resultado = await transacao(async t => {
    // ON CONFLICT não mexe em criado_em, então ele fica o original sozinho.
    // `xmax = 0` só é verdade numa linha recém-inserida: conta novos x atualizados.
    let novos = 0
    for (const l of linhas) {
      const r = await t.get<{ novo: boolean }>(`
        INSERT INTO colaboradores (matricula, unidade, status, promax, nome, filial, funcao, criado_em, atualizado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (matricula) DO UPDATE SET
          unidade = excluded.unidade, status = excluded.status, promax = excluded.promax, nome = excluded.nome,
          filial = excluded.filial, funcao = excluded.funcao, atualizado_em = excluded.atualizado_em
        RETURNING (xmax = 0) AS novo
      `, l.matricula, unidade, l.status, l.promax, l.nome, l.filial, l.funcao, agora, agora)
      if (r?.novo) novos++
    }
    return { totalLinhas: linhas.length, novos, atualizados: linhas.length - novos }
  })

  res.json(resultado)
}))

colaboradoresRouter.patch('/:matricula', requireAdmin, rota(async (req, res) => {
  const corpo = req.body as Record<string, unknown>
  const campos = CAMPOS_EDITAVEIS.filter(c => corpo[c] !== undefined)
  if (campos.length > 0) {
    const sql = `UPDATE colaboradores SET ${campos.map(c => `${c} = ?`).join(', ')}, atualizado_em = ? WHERE matricula = ?`
    await db.run(sql, ...campos.map(c => String(corpo[c])), new Date().toISOString(), req.params.matricula)
  }
  res.json({ ok: true })
}))

colaboradoresRouter.delete('/:matricula', requireAdmin, rota(async (req, res) => {
  await db.run('DELETE FROM colaboradores WHERE matricula = ?', req.params.matricula)
  res.json({ ok: true })
}))
