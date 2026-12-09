import type { Request, Response, NextFunction } from 'express'
import { buscarCallerPorToken } from '../lib/sessao.js'
import { HttpError } from '../lib/rota.js'

// Nome do cookie — usado tanto aqui (ler) quanto em routes/auth.ts (criar/
// apagar no login/logout). httpOnly (JS do navegador não lê/altera) +
// sameSite=lax (tudo dentro do Tailscale é mesma origem — porta única, ver
// index.ts) — ver plano pra "secure:false" (HTTP puro dentro do túnel
// Tailscale, que já criptografa o transporte).
export const COOKIE_SESSAO = 'gv_sessao'
export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: false,
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 dias — mesmo prazo da sessão em si (lib/sessao.ts)
}

// Preenche req.caller a partir do cookie de sessão, ou corta com 401 — toda
// rota que precisa de login passa por isso primeiro (nunca checagem solta
// dentro da própria rota).
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[COOKIE_SESSAO]
  const caller = token ? buscarCallerPorToken(token) : null
  if (!caller) throw new HttpError(401, 'Não autenticado.')
  req.caller = caller
  next()
}

// Só depois de requireAuth — corta com 403 se não for admin. Usado nas
// telas/ações admin-only (import, Usuários, fetchUnidadesDistintas etc.)
// que hoje só são protegidas pelo roteamento do front + pelas Regras de
// Segurança do Firestore; aqui isso precisa ser um guard de verdade.
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (req.caller?.role !== 'admin') throw new HttpError(403, 'Só administradores.')
  next()
}
