import bcrypt from 'bcryptjs'

// bcryptjs (puro JS, sem build nativo — ver plano) em vez de bcrypt. Custo
// de CPU maior não importa aqui: login é esporádico, time pequeno.
const SALT_ROUNDS = 10

export function hashSenha(senha: string): string {
  return bcrypt.hashSync(senha, SALT_ROUNDS)
}

export function verificarSenha(senha: string, hash: string): boolean {
  return bcrypt.compareSync(senha, hash)
}
