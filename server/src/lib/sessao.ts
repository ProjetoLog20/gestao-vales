import crypto from 'node:crypto'
import { db } from '../db.js'
import { buscarUnidadesDoUsuario } from './autorizacao.js'
import type { Caller, Role } from '../types.js'

// Sessão por token opaco guardado no banco (não JWT: revogar na hora importa
// mais aqui do que economizar 1 lookup indexado por request). Expira em 30
// dias corridos, sem renovação automática.
const DIAS_EXPIRACAO = 30

export async function criarSessao(usuarioId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url')
  const agora = new Date()
  const expira = new Date(agora.getTime() + DIAS_EXPIRACAO * 24 * 60 * 60 * 1000)
  await db.run('INSERT INTO sessions (id, usuario_id, criado_em, expira_em) VALUES (?, ?, ?, ?)',
    token, usuarioId, agora.toISOString(), expira.toISOString())
  // Aproveita o login para limpar sessões vencidas de todo mundo.
  await db.run('DELETE FROM sessions WHERE expira_em < ?', agora.toISOString())
  return token
}

interface SessaoRow {
  usuario_id: string
  expira_em: string
  email: string
  role: Role
}

// Resolve o token para o Caller (id/e-mail/role/unidades) — null se não
// existe ou expirou.
export async function buscarCallerPorToken(token: string): Promise<Caller | null> {
  const row = await db.get<SessaoRow>(`
    SELECT s.usuario_id, s.expira_em, u.email, u.role
    FROM sessions s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.id = ?
  `, token)

  if (!row) return null
  if (new Date(row.expira_em) < new Date()) {
    await db.run('DELETE FROM sessions WHERE id = ?', token)
    return null
  }
  return { id: row.usuario_id, email: row.email, role: row.role, unidades: await buscarUnidadesDoUsuario(row.usuario_id) }
}

export async function apagarSessao(token: string): Promise<void> {
  await db.run('DELETE FROM sessions WHERE id = ?', token)
}

// Usado ao apagar um usuário ou resetar a senha dele — trava qualquer sessão
// já aberta na hora, não espera expirar.
export async function apagarSessoesDoUsuario(usuarioId: string): Promise<void> {
  await db.run('DELETE FROM sessions WHERE usuario_id = ?', usuarioId)
}
