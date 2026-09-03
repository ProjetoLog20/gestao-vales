import {
  signInWithEmailAndPassword,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import { auth } from './firebase'
import { fetchUsuarioPorId } from './db'
import type { AuthUser } from '@/types'

// ── Autenticação (Firebase Auth) ────────────────────────────────────────────
// Substitui o localStorage local. Firebase Auth sozinho não guarda role/
// unidade — depois do login, busca o perfil em usuarios/{uid} (ver
// fetchUsuarioPorId em lib/db.ts) pra montar o AuthUser que o resto do app
// usa. Se não existir perfil, trata como erro (conta sem acesso configurado)
// em vez de deixar logar com role indefinido.

async function toAuthUser(firebaseUser: FirebaseUser): Promise<AuthUser> {
  const perfil = await fetchUsuarioPorId(firebaseUser.uid)
  if (!perfil) {
    throw new Error('Perfil de usuário não encontrado — contate o administrador.')
  }
  return { id: firebaseUser.uid, email: perfil.email, role: perfil.role, unidade: perfil.unidade }
}

function mensagemErro(err: unknown): string {
  const code = (err as { code?: string })?.code
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-email':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha inválidos.'
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas — aguarde um pouco e tente de novo.'
    case 'auth/network-request-failed':
      return 'Falha de conexão. Verifique sua internet e tente de novo.'
    default:
      return err instanceof Error ? err.message : 'Não foi possível entrar.'
  }
}

export async function signIn(email: string, password: string): Promise<{ user: AuthUser | null; error: Error | null }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password)
    const user = await toAuthUser(cred.user)
    return { user, error: null }
  } catch (err) {
    return { user: null, error: new Error(mensagemErro(err)) }
  }
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth)
}

// Assinatura ao estado de autenticação do Firebase — chamado uma vez no
// AuthProvider, dispara de novo sozinho quando o token expira/é renovado
// (diferente do getSession() avulso do local-auth.ts antigo, que só lia uma
// vez no carregamento).
export function onAuthStateChanged(callback: (user: AuthUser | null) => void): () => void {
  return firebaseOnAuthStateChanged(auth, async firebaseUser => {
    if (!firebaseUser) {
      callback(null)
      return
    }
    try {
      callback(await toAuthUser(firebaseUser))
    } catch {
      // Conta existe no Firebase Auth mas sem perfil em usuarios/{uid} —
      // não dá pra saber o role, então trata como deslogado.
      callback(null)
    }
  })
}
