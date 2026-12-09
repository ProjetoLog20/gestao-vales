import { Router } from 'express'
import crypto from 'node:crypto'
import { db, transacao, ehViolacaoUnica, type Consulta } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { hashSenha } from '../lib/senha.js'
import { apagarSessoesDoUsuario } from '../lib/sessao.js'
import { usuarioFromRow } from '../lib/mapeamento.js'
import type { Role } from '../types.js'

export const usuariosRouter = Router()
usuariosRouter.use(requireAuth, requireAdmin)

const ROLES: Role[] = ['admin', 'unidade']

async function gravarUnidades(t: Consulta, usuarioId: string, unidades: string[]): Promise<void> {
  await t.run('DELETE FROM usuario_unidades WHERE usuario_id = ?', usuarioId)
  for (const u of new Set(unidades.map(String))) {
    await t.run('INSERT INTO usuario_unidades (usuario_id, unidade) VALUES (?, ?)', usuarioId, u)
  }
}

usuariosRouter.get('/', rota(async (_req, res) => {
  const rows = await db.all<Parameters<typeof usuarioFromRow>[0]>('SELECT id, nome, email, role, criado_em FROM usuarios ORDER BY nome')
  const uu = await db.all<{ usuario_id: string; unidade: string }>('SELECT usuario_id, unidade FROM usuario_unidades ORDER BY unidade')
  const porUsuario = new Map<string, string[]>()
  for (const r of uu) porUsuario.set(r.usuario_id, [...(porUsuario.get(r.usuario_id) ?? []), r.unidade])
  res.json(rows.map(r => usuarioFromRow(r, porUsuario.get(r.id) ?? [])))
}))

// Um usuário pode receber MAIS DE UMA unidade de uma vez (ver
// usuario_unidades em schema.ts).
usuariosRouter.post('/', rota(async (req, res) => {
  const { nome, email, senha, role, unidades } = req.body as {
    nome: string; email: string; senha: string; role: Role; unidades: string[]
  }
  if (!nome || !email || !senha) throw new HttpError(400, 'Nome, e-mail e senha são obrigatórios.')
  if (!ROLES.includes(role)) throw new HttpError(400, 'Perfil inválido.')

  const id = crypto.randomUUID()
  const agora = new Date().toISOString()
  const emailNorm = email.trim().toLowerCase()
  try {
    await transacao(async t => {
      await t.run(`
        INSERT INTO usuarios (id, nome, email, role, senha_hash, criado_em)
        VALUES (?, ?, ?, ?, ?, ?)
      `, id, nome, emailNorm, role, hashSenha(senha), agora)
      await gravarUnidades(t, id, unidades ?? [])
    })
  } catch (err) {
    if (ehViolacaoUnica(err)) throw new HttpError(409, 'Já existe um usuário com esse e-mail.')
    throw err
  }
  res.json({ id, nome, email: emailNorm, role, unidades: unidades ?? [], criadoEm: agora })
}))

// Edita nome, perfil e/ou unidades — só esses campos (lista fechada, nunca
// nomes de coluna vindos do corpo da requisição).
usuariosRouter.patch('/:id', rota(async (req, res) => {
  const { nome, role, unidades } = req.body as Partial<{ nome: string; role: Role; unidades: string[] }>
  if (role !== undefined && !ROLES.includes(role)) throw new HttpError(400, 'Perfil inválido.')
  await transacao(async t => {
    if (nome !== undefined) await t.run('UPDATE usuarios SET nome = ? WHERE id = ?', String(nome), req.params.id)
    if (role !== undefined) await t.run('UPDATE usuarios SET role = ? WHERE id = ?', role, req.params.id)
    if (unidades !== undefined) await gravarUnidades(t, req.params.id, unidades)
  })
  res.json({ ok: true })
}))

// Reset de senha — só admin reseta. Derruba qualquer sessão aberta dessa
// conta na hora.
usuariosRouter.post('/:id/senha', rota(async (req, res) => {
  const { senha } = req.body as { senha: string }
  if (!senha || senha.length < 4) throw new HttpError(400, 'Senha precisa ter pelo menos 4 caracteres.')
  await db.run('UPDATE usuarios SET senha_hash = ? WHERE id = ?', hashSenha(senha), req.params.id)
  await apagarSessoesDoUsuario(req.params.id)
  res.json({ ok: true })
}))

// Remove o acesso por completo (sessões caem junto, pela FK em cascata).
usuariosRouter.delete('/:id', rota(async (req, res) => {
  if (req.params.id === req.caller!.id) throw new HttpError(400, 'Você não pode apagar a sua própria conta.')
  await db.run('DELETE FROM usuarios WHERE id = ?', req.params.id)
  res.json({ ok: true })
}))
