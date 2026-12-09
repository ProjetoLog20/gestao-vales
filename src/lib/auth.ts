import { apiFetch } from './api'
import type { AuthUser } from '@/types'

// ── Autenticação (backend próprio — ver plano de migração) ─────────────────
// Mesmo contrato exportado de antes (signIn/signOut/onAuthStateChanged) —
// AuthContext.tsx e ProtectedRoute.tsx não precisam mudar nada.

export async function signIn(email: string, senha: string): Promise<{ user: AuthUser | null; error: Error | null }> {
  try {
    const user = await apiFetch<AuthUser>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), senha }),
    })
    return { user, error: null }
  } catch (err) {
    return { user: null, error: err instanceof Error ? err : new Error('Não foi possível entrar.') }
  }
}

export async function signOut(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' })
}

// Sem equivalente real de "push" do Firebase aqui (sessão por cookie, não
// token renovado por SDK) — mas o app nunca precisou disso de verdade, só
// de "checar 1x ao carregar + atualizar no login/logout explícito" (ver
// AuthContext.tsx). Chama o callback uma vez com o resultado de /me (401 =
// deslogado) e devolve um unsubscribe vazio.
export function onAuthStateChanged(callback: (user: AuthUser | null) => void): () => void {
  apiFetch<AuthUser>('/api/auth/me')
    .then(callback)
    .catch(() => callback(null))
  return () => {}
}
