import { Router } from 'express'
import crypto from 'node:crypto'
import { db } from '../db.js'
import { rota, HttpError } from '../lib/rota.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'
import { hashSenha } from '../lib/senha.js'
import { apagarSessoesDoUsuario } from '../lib/sessao.js'
import { buscarUnidadesDoUsuario } from '../lib/autorizacao.js'
import { usuarioFromRow } from '../lib/mapeamento.js'
import type { Role } from '../types.js'

export const usuariosRouter = Router()
usuariosRouter.use(requireAuth, requireAdmin)

function gravarUnidades(usuarioId: string, unidades: string[]): void {
  db.prepare('DELETE FROM usuario_unidades WHERE usuario_id = ?').run(usuarioId)
  const inserir = db.prepare('INSERT INTO usuario_unidades (usuario_id, unidade) VALUES (?, ?)')
  for (const u of unidades) inserir.run(usuarioId, u)
}

usuariosRouter.get('/', rota(async (_req, res) => {
  const rows = db.prepare('SELECT id, nome, email, role, criado_em FROM usuarios ORDER BY nome')
    .all() as Parameters<typeof usuarioFromRow>[0][]
  res.json(rows.map(r => usuarioFromRow(r, buscarUnidadesDoUsuario(r.id))))
}))

// Antes precisava de uma 2ª instância do Firebase pra não derrubar a
// sessão do admin (ver criarUsuario.ts original) — aqui é só um INSERT, sem
// esse problema (a conta de login e o perfil são a mesma linha). Um usuário
// pode receber MAIS DE UMA unidade de uma vez (ver usuario_unidades em
// schema.ts).
usuariosRouter.post('/', rota(async (req, res) => {
  const { nome, email, senha, role, unidades } = req.body as {
    nome: string; email: string; senha: string; role: Role; unidades: string[]
  }
  if (!nome || !email || !senha) throw new HttpError(400, 'Nome, e-mail e senha são obrigatórios.')

  const id = crypto.randomUUID()
  const agora = new Date().toISOString()
  try {
    db.exec('BEGIN')
    db.prepare(`
      INSERT INTO usuarios (id, nome, email, role, senha_hash, criado_em)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, nome, email.trim().toLowerCase(), role, hashSenha(senha), agora)
    gravarUnidades(id, unidades ?? [])
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    if (String(err).includes('UNIQUE')) throw new HttpError(409, 'Já existe um usuário com esse e-mail.')
    throw err
  }
  res.json({ id, nome, email, role, unidades: unidades ?? [], criadoEm: agora })
}))

usuariosRouter.patch('/:id', rota(async (req, res) => {
  const { unidades, ...resto } = req.body as Partial<{ nome: string; role: Role; unidades: string[] }>
  const colunas = Object.keys(resto)
  if (colunas.length > 0) {
    const sql = `UPDATE usuarios SET ${colunas.map(c => `${c} = ?`).join(', ')} WHERE id = ?`
    db.prepare(sql).run(...Object.values(resto), req.params.id)
  }
  if (unidades !== undefined) gravarUnidades(req.params.id, unidades)
  res.json({ ok: true })
}))

// Reset de senha — não existe "esqueci minha senha" self-service (sem
// infra de e-mail hoje); só admin reseta. Derruba qualquer sessão aberta
// dessa conta na hora (ver lib/sessao.ts).
usuariosRouter.post('/:id/senha', rota(async (req, res) => {
  const { senha } = req.body as { senha: string }
  if (!senha || senha.length < 4) throw new HttpError(400, 'Senha precisa ter pelo menos 4 caracteres.')
  db.prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?').run(hashSenha(senha), req.params.id)
  apagarSessoesDoUsuario(req.params.id)
  res.json({ ok: true })
}))

// Remove o acesso por completo (diferente do Firebase: lá só apagava o
// perfil, a conta de login ficava órfã no Firebase Auth — aqui é a mesma
// linha, apaga tudo de uma vez). Derruba sessão aberta na hora.
usuariosRouter.delete('/:id', rota(async (req, res) => {
  db.prepare('DELETE FROM usuarios WHERE id = ?').run(req.params.id)
  apagarSessoesDoUsuario(req.params.id)
  res.json({ ok: true })
}))
