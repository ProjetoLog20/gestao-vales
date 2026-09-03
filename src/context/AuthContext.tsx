import { createContext, useContext, useEffect, useState } from 'react'
import * as authLib from '@/lib/auth'
import type { AuthUser, Role } from '@/types'

interface AuthContextValue {
  user: AuthUser | null
  role: Role | null
  unidade: string | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // onAuthStateChanged dispara uma vez já no início (com o estado atual —
    // logado ou não) e de novo sempre que o login mudar/o token expirar.
    const unsubscribe = authLib.onAuthStateChanged(u => {
      setUser(u)
      setLoading(false)
    })
    return unsubscribe
  }, [])

  async function signIn(email: string, password: string) {
    const { user: u, error } = await authLib.signIn(email, password)
    if (u) setUser(u)
    return { error }
  }

  async function signOut() {
    await authLib.signOut()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, role: user?.role ?? null, unidade: user?.unidade ?? null, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
