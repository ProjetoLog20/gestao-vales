import type { AuthUser, Role } from '@/types'

// ── Autenticação local (placeholder) ─────────────────────────────────────────
// Sem backend por enquanto: os usuários ficam numa lista salva no localStorage
// deste navegador, e a senha é comparada por hash SHA-256 (não é criptografia
// de verdade, só evita guardar a senha em texto puro). Isso é só para prototipar
// a tela de login com o mesmo layout do painel_multas.
//
// Quando o backend definitivo existir, troque as 3 funções abaixo
// (signIn/getSession/signOut) por chamadas à API real — o AuthContext e as
// telas não precisam mudar.

const USERS_KEY = 'gestao_vales_users'
const SESSION_KEY = 'gestao_vales_session'

interface StoredUser {
  id: string
  email: string
  passwordHash: string
  role: Role
  unidade: string | null
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// Usuário padrão criado na primeira vez que o app roda neste navegador.
// Troque a senha depois de entrar (tela de administração ainda não existe —
// por ora, edite DEFAULT_PASSWORD abaixo e limpe o localStorage para resetar).
const DEFAULT_ADMIN_EMAIL = 'corpcustoslog20@gmail.com'
const DEFAULT_PASSWORD = 'troque123'

async function seedIfEmpty(): Promise<void> {
  if (localStorage.getItem(USERS_KEY)) return
  const passwordHash = await sha256(DEFAULT_PASSWORD)
  const admin: StoredUser = {
    id: 'admin-local',
    email: DEFAULT_ADMIN_EMAIL,
    passwordHash,
    role: 'admin',
    unidade: null,
  }
  localStorage.setItem(USERS_KEY, JSON.stringify([admin]))
}

function loadUsers(): StoredUser[] {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]')
  } catch {
    return []
  }
}

function toAuthUser(u: StoredUser): AuthUser {
  return { id: u.id, email: u.email, role: u.role, unidade: u.unidade }
}

export async function signIn(email: string, password: string): Promise<{ user: AuthUser | null; error: Error | null }> {
  await seedIfEmpty()
  const hash = await sha256(password)
  const user = loadUsers().find(u => u.email.toLowerCase() === email.trim().toLowerCase() && u.passwordHash === hash)
  if (!user) return { user: null, error: new Error('E-mail ou senha inválidos.') }
  localStorage.setItem(SESSION_KEY, JSON.stringify(toAuthUser(user)))
  return { user: toAuthUser(user), error: null }
}

export async function getSession(): Promise<AuthUser | null> {
  await seedIfEmpty()
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

export async function signOut(): Promise<void> {
  localStorage.removeItem(SESSION_KEY)
}
