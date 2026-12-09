import crypto from 'node:crypto'
import { db } from '../src/db.js'
import { hashSenha } from '../src/lib/senha.js'

for (const [email, unidade] of [['unidadea@teste.com', 'UNIDADE_A'], ['unidadeb@teste.com', 'UNIDADE_B']] as const) {
  const id = crypto.randomUUID()
  db.prepare(`
    INSERT INTO usuarios (id, nome, email, role, unidade, senha_hash, criado_em)
    VALUES (?, ?, ?, 'unidade', ?, ?, ?)
  `).run(id, unidade, email, unidade, hashSenha('senha123'), new Date().toISOString())
  console.log(`criado ${email} / ${unidade}`)
}

const rows = db.prepare('SELECT email, role, unidade FROM usuarios').all()
console.log(JSON.stringify(rows, null, 2))
