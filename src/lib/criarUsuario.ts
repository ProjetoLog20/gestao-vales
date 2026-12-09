import { apiFetch } from './api'
import type { Role } from '@/types'

// Antes precisava de uma 2ª instância do Firebase pra criar a conta de
// outra pessoa sem derrubar a sessão de quem está logado (ver histórico no
// git) — com backend próprio isso é só um POST autenticado: a conta de
// login e o perfil (role/unidade) são a MESMA linha em `usuarios`, não tem
// sessão de terceiro pra proteger.
export async function criarUsuario(dados: {
  nome: string
  email: string
  senha: string
  role: Role
  unidades: string[]
}): Promise<void> {
  await apiFetch('/api/usuarios', { method: 'POST', body: JSON.stringify(dados) })
}
