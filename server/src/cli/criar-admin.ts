// Cria um administrador direto no banco — necessário uma vez, porque a tela
// de Usuários só existe para quem já está logado como admin.
//
// Uso (com DATABASE_URL definida):
//   node dist/cli/criar-admin.js <email> <senha> "<nome>"
// Em desenvolvimento: npx tsx src/cli/criar-admin.ts <email> <senha> "<nome>"
import crypto from 'node:crypto'
import { db, pool, iniciarBanco, ehViolacaoUnica } from '../db.js'
import { hashSenha } from '../lib/senha.js'

const [email, senha, nome] = process.argv.slice(2)
if (!email || !senha || !nome) {
  console.error('Uso: node dist/cli/criar-admin.js <email> <senha> "<nome>"')
  process.exit(1)
}
if (senha.length < 8) {
  console.error('Use uma senha de pelo menos 8 caracteres.')
  process.exit(1)
}

try {
  await iniciarBanco()
  const id = crypto.randomUUID()
  await db.run(`
    INSERT INTO usuarios (id, nome, email, role, senha_hash, criado_em)
    VALUES (?, ?, ?, 'admin', ?, ?)
  `, id, nome, email.trim().toLowerCase(), hashSenha(senha), new Date().toISOString())
  console.log(`Administrador criado: ${email.trim().toLowerCase()}`)
} catch (err) {
  if (ehViolacaoUnica(err)) console.error('Já existe um usuário com esse e-mail.')
  else console.error(err)
  process.exitCode = 1
} finally {
  await pool.end()
}
