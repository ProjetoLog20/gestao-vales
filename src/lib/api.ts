// ── Cliente HTTP do backend próprio ─────────────────────────────────────────
// Substitui o SDK do Firebase (Firestore + Auth) — ver plano de migração em
// .claude/plans. `credentials: 'include'` manda o cookie de sessão
// (ver server/src/middleware/auth.ts); path relativo (`/api/...`) funciona
// igual em dev (proxy do Vite, ver vite.config.ts) e em produção (mesmo
// processo/porta servindo front + API, ver server/src/index.ts).
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? res.statusText)
  }

  // 204/respostas sem corpo (nenhuma rota usa hoje, mas defensivo)
  const texto = await res.text()
  return (texto ? JSON.parse(texto) : undefined) as T
}
