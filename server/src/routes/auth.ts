import { Router } from 'express'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { verificarSenha } from '../lib/senha.js'
import { criarSessao, apagarSessao } from '../lib/sessao.js'
import { buscarUnidadesDoUsuario } from '../lib/autorizacao.js'
import { minutosBloqueado, registrarFalha, limparFalhas } from '../lib/limiteLogin.js'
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
  const emailNorm = email.trim().toLowerCase()
  const ip = req.ip ?? 'desconhecido'

  const espera = minutosBloqueado(ip, emailNorm)
  if (espera > 0) {
    throw new HttpError(429, `Muitas tentativas erradas. Tente de novo em ${espera} minuto${espera > 1 ? 's' : ''}.`)
  }

  const row = await db.get<UsuarioAuthRow>('SELECT id, email, role, senha_hash FROM usuarios WHERE email = ?', emailNorm)

  // Mesma mensagem pra "não existe" e "senha errada" — não dar dica de qual
  // dos dois errou.
  if (!row || !verificarSenha(senha, row.senha_hash)) {
    registrarFalha(ip, emailNorm)
    throw new HttpError(401, 'E-mail ou senha inválidos.')
  }
  limparFalhas(ip, emailNorm)

  const token = await criarSessao(row.id)
  res.cookie(COOKIE_SESSAO, token, COOKIE_OPTS)
  const user: AuthUser = { id: row.id, email: row.email, role: row.role, unidades: await buscarUnidadesDoUsuario(row.id) }
  res.json(user)
}))

authRouter.post('/logout', rota(async (req, res) => {
  const token = req.cookies?.[COOKIE_SESSAO] as string | undefined
  if (token) await apagarSessao(token)
  res.clearCookie(COOKIE_SESSAO)
  res.json({ ok: true })
}))

authRouter.get('/me', requireAuth, rota(async (req, res) => {
  const row = await db.get<Omit<UsuarioAuthRow, 'senha_hash'>>('SELECT id, email, role FROM usuarios WHERE id = ?', req.caller!.id)
  if (!row) throw new HttpError(401, 'Não autenticado.')
  const user: AuthUser = { id: row.id, email: row.email, role: row.role, unidades: await buscarUnidadesDoUsuario(row.id) }
  res.json(user)
}))
