import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

export const unidadesRouter = Router()
unidadesRouter.use(requireAuth)

// Registro padronizado de unidades — fonte única pro seletor de unidade em
// Usuários, Prazos e na importação de vales/colaboradores (ver comentário em
// schema.ts). Leitura liberada pra qualquer logado (precisa pra popular o
// seletor de importação de quem não é admin também); escrita só admin.
unidadesRouter.get('/', rota(async (_req, res) => {
  const rows = db.prepare('SELECT nome FROM unidades ORDER BY nome').all() as { nome: string }[]
  res.json(rows.map(r => r.nome))
}))

unidadesRouter.post('/', requireAdmin, rota(async (req, res) => {
  const nome = String((req.body as { nome?: string }).nome ?? '').trim()
  if (!nome) throw new HttpError(400, 'Nome da unidade obrigatório.')
  db.prepare('INSERT INTO unidades (nome, criado_em) VALUES (?, ?) ON CONFLICT(nome) DO NOTHING')
    .run(nome, new Date().toISOString())
  res.json({ ok: true })
}))

unidadesRouter.delete('/:nome', requireAdmin, rota(async (req, res) => {
  db.prepare('DELETE FROM unidades WHERE nome = ?').run(req.params.nome)
  res.json({ ok: true })
}))

// Apaga TODOS os vales/tratativas/abonos futuros/ND/colaboradores/freteiros
// gravados com essa unidade — pra permitir reimportar do zero (ex.: dados
// importados antes do nome da unidade ser padronizado). Não mexe na unidade
// em si (continua cadastrada) nem no prazo configurado pra ela — só os dados
// "importáveis". Ação sem volta, por isso confirmação por texto no front
// (ver UnidadesCadastro.tsx) antes de chamar isso.
unidadesRouter.delete('/:nome/dados', requireAdmin, rota(async (req, res) => {
  const nome = req.params.nome

  db.exec('BEGIN')
  try {
    const contar = (tabela: string) => (db.prepare(`SELECT COUNT(*) as n FROM ${tabela} WHERE unidade = ?`).get(nome) as { n: number }).n
    const resultado = {
      vales: contar('vales'),
      tratativas: contar('tratativas'),
      abonosFuturos: contar('abonos_futuros'),
      notasDebito: contar('notas_debito'),
      colaboradores: contar('colaboradores'),
      freteiros: contar('freteiros'),
    }

    db.prepare('DELETE FROM vales WHERE unidade = ?').run(nome)
    db.prepare('DELETE FROM tratativas WHERE unidade = ?').run(nome)
    db.prepare('DELETE FROM abonos_futuros WHERE unidade = ?').run(nome) // cascata em abono_futuro_recuperacoes (FK)
    db.prepare('DELETE FROM notas_debito WHERE unidade = ?').run(nome)
    db.prepare('DELETE FROM colaboradores WHERE unidade = ?').run(nome)
    db.prepare('DELETE FROM freteiros WHERE unidade = ?').run(nome)

    db.exec('COMMIT')
    res.json(resultado)
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}))
