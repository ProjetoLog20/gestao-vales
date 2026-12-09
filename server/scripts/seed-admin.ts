// Bootstrap do primeiro admin — equivalente ao que o README antigo pedia
// pra fazer manualmente no console do Firebase (Authentication + doc em
// usuarios/{uid}). Com backend próprio, toda criação de usuário normal
// passa por POST /api/usuarios, que exige admin logado — então o PRIMEIRO
// precisa ser criado direto no banco, uma única vez.
//
// Uso: npx tsx scripts/seed-admin.ts <email> <senha> <nome>
import crypto from 'node:crypto'
import { db } from '../src/db.js'
import { hashSenha } from '../src/lib/senha.js'

const [email, senha, nome] = process.argv.slice(2)
if (!email || !senha || !nome) {
  console.error('Uso: npx tsx scripts/seed-admin.ts <email> <senha> <nome>')
  process.exit(1)
}

const id = crypto.randomUUID()
db.prepare(`
  INSERT INTO usuarios (id, nome, email, role, unidade, senha_hash, criado_em)
  VALUES (?, ?, ?, 'admin', NULL, ?, ?)
`).run(id, nome, email.trim().toLowerCase(), hashSenha(senha), new Date().toISOString())

console.log(`Admin criado: ${email} (id ${id})`)
