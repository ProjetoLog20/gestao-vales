import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { verificarSenha } from '../lib/senha.js'
import { criarSessao, apagarSessao } from '../lib/sessao.js'
import { buscarUnidadesDoUsuario } from '../lib/autorizacao.js'
import { COOKIE_SESSAO, COOKIE_OPTS, requireAuth } from '../middleware/auth.js'
import type { AuthUser, Role } from '../types.js'

export const authRouter = Router()

interface UsuarioAuthRow {
  id: string
  email: string
  role: Role
  senha_hash: string
}

authRouter.post('/login', rota(async (req, res) => {
  const { email, senha } = req.body as { email?: string; senha?: string }
  if (!email || !senha) throw new HttpError(400, 'E-mail e senha são obrigatórios.')

  const row = db.prepare('SELECT id, email, role, senha_hash FROM usuarios WHERE email = ?')
    .get(email.trim().toLowerCase()) as UsuarioAuthRow | undefined

  // Mesma mensagem pra "não existe" e "senha errada" — não dar dica de qual
  // dos dois errou (mesmo padrão que o Firebase Auth já dava: "E-mail ou
  // senha inválidos", ver mensagemErro em src/lib/auth.ts original).
  if (!row || !verificarSenha(senha, row.senha_hash)) {
    throw new HttpError(401, 'E-mail ou senha inválidos.')
  }

  const token = criarSessao(row.id)
  res.cookie(COOKIE_SESSAO, token, COOKIE_OPTS)
  const user: AuthUser = { id: row.id, email: row.email, role: row.role, unidades: buscarUnidadesDoUsuario(row.id) }
  res.json(user)
}))

authRouter.post('/logout', (req, res) => {
  const token = req.cookies?.[COOKIE_SESSAO]
  if (token) apagarSessao(token)
  res.clearCookie(COOKIE_SESSAO)
  res.json({ ok: true })
})

authRouter.get('/me', requireAuth, rota(async (req, res) => {
  const row = db.prepare('SELECT id, email, role FROM usuarios WHERE id = ?')
    .get(req.caller!.id) as Omit<UsuarioAuthRow, 'senha_hash'> | undefined
  if (!row) throw new HttpError(401, 'Não autenticado.')
  const user: AuthUser = { id: row.id, email: row.email, role: row.role, unidades: buscarUnidadesDoUsuario(row.id) }
  res.json(user)
}))
