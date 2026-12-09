import { Router } from 'express'
import { db, transacao } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

export const unidadesRouter = Router()
unidadesRouter.use(requireAuth)

// Registro padronizado de unidades — fonte única pro seletor de unidade em
// Usuários, Prazos e na importação. Leitura liberada pra qualquer logado;
// escrita só admin.
unidadesRouter.get('/', rota(async (_req, res) => {
  const rows = await db.all<{ nome: string }>('SELECT nome FROM unidades ORDER BY nome')
  res.json(rows.map(r => r.nome))
}))

unidadesRouter.post('/', requireAdmin, rota(async (req, res) => {
  const nome = String((req.body as { nome?: string }).nome ?? '').trim()
  if (!nome) throw new HttpError(400, 'Nome da unidade obrigatório.')
  await db.run('INSERT INTO unidades (nome, criado_em) VALUES (?, ?) ON CONFLICT (nome) DO NOTHING', nome, new Date().toISOString())
  res.json({ ok: true })
}))

unidadesRouter.delete('/:nome', requireAdmin, rota(async (req, res) => {
  await db.run('DELETE FROM unidades WHERE nome = ?', req.params.nome)
  res.json({ ok: true })
}))

// Tabelas com coluna `unidade` apagadas por DELETE /:nome/dados (nomes fixos,
// nunca vindos da requisição).
const TABELAS_DA_UNIDADE = {
  vales: 'vales',
  tratativas: 'tratativas',
  abonosFuturos: 'abonos_futuros', // cascata em abono_futuro_recuperacoes (FK)
  notasDebito: 'notas_debito',
  colaboradores: 'colaboradores',
  freteiros: 'freteiros',
} as const

// Apaga TODOS os vales/tratativas/abonos futuros/ND/colaboradores/freteiros
// gravados com essa unidade — pra permitir reimportar do zero. Não mexe na
// unidade em si nem no prazo dela. Ação sem volta: o front pede confirmação
// por texto (ver UnidadesCadastro.tsx).
unidadesRouter.delete('/:nome/dados', requireAdmin, rota(async (req, res) => {
  const nome = req.params.nome
  const resultado = await transacao(async t => {
    const contagem: Record<string, number> = {}
    for (const [chave, tabela] of Object.entries(TABELAS_DA_UNIDADE)) {
      contagem[chave] = await t.run(`DELETE FROM ${tabela} WHERE unidade = ?`, nome)
    }
    return contagem
  })
  res.json(resultado)
}))
