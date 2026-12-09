import type { Request, Response, NextFunction } from 'express'
import { buscarCallerPorToken } from '../lib/sessao.js'
import { HttpError } from '../lib/rota.js'

// Nome do cookie — usado aqui (ler) e em routes/auth.ts (criar/apagar).
// Nome próprio de propósito: no Portal LOG20 vários sistemas ficam no mesmo
// endereço (portas diferentes) e recebem os mesmos cookies.
// httpOnly (o JS do navegador não lê) + sameSite=lax. `secure` só com HTTPS:
// COOKIE_SECURE=true quando o sistema for servido por https://.
export const COOKIE_SESSAO = 'gv_sessao'
export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.COOKIE_SECURE === 'true',
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 dias — mesmo prazo da sessão (lib/sessao.ts)
}

// Preenche req.caller a partir do cookie de sessão, ou corta com 401 — toda
// rota que precisa de login passa por isso primeiro.
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[COOKIE_SESSAO] as string | undefined
  if (!token) { next(new HttpError(401, 'Não autenticado.')); return }
  buscarCallerPorToken(token)
    .then(caller => {
      if (!caller) throw new HttpError(401, 'Não autenticado.')
      req.caller = caller
      next()
    })
    .catch(next)
}

// Só depois de requireAuth — corta com 403 se não for admin.
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (req.caller?.role !== 'admin') { next(new HttpError(403, 'Só administradores.')); return }
  next()
}
