import crypto from 'node:crypto'
import { db } from '../db.js'
import { buscarUnidadesDoUsuario } from './autorizacao.js'
import type { Caller, Role } from '../types.js'

// Sessão por token opaco guardado no banco (não JWT — ver plano: revogar
// na hora importa mais aqui do que economizar 1 lookup indexado por
// request, e o banco é local/pequeno). Expira em 30 dias corridos; sem
// renovação automática por ora (login de novo depois de 1 mês é aceitável
// pra esse time pequeno).
const DIAS_EXPIRACAO = 30

export function criarSessao(usuarioId: string): string {
  const token = crypto.randomBytes(32).toString('base64url')
  const agora = new Date()
  const expira = new Date(agora.getTime() + DIAS_EXPIRACAO * 24 * 60 * 60 * 1000)
  db.prepare('INSERT INTO sessions (id, usuario_id, criado_em, expira_em) VALUES (?, ?, ?, ?)')
    .run(token, usuarioId, agora.toISOString(), expira.toISOString())
  return token
}

interface SessaoRow {
  usuario_id: string
  expira_em: string
  role: Role
}

// Resolve o token pro Caller (id/role/unidades) — null se não existe,
// expirou, ou (caso raro) o usuário foi apagado mas a sessão ainda não foi
// (o ON DELETE CASCADE do schema já cobre isso, mas o check de expira_em
// não).
export function buscarCallerPorToken(token: string): Caller | null {
  const row = db.prepare(`
    SELECT s.usuario_id, s.expira_em, u.role
    FROM sessions s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.id = ?
  `).get(token) as SessaoRow | undefined

  if (!row) return null
  if (new Date(row.expira_em) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(token)
    return null
  }
  return { id: row.usuario_id, role: row.role, unidades: buscarUnidadesDoUsuario(row.usuario_id) }
}

export function apagarSessao(token: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(token)
}

// Usado ao desativar/apagar um usuário ou resetar a senha dele — trava
// qualquer sessão já aberta na hora, não espera expirar.
export function apagarSessoesDoUsuario(usuarioId: string): void {
  db.prepare('DELETE FROM sessions WHERE usuario_id = ?').run(usuarioId)
}
