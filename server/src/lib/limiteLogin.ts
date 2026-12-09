// Limite de tentativas de login erradas, em memória (um único processo).
// Conta por e-mail+IP e também só por IP, pra cobrir tanto quem insiste numa
// conta quanto quem testa várias contas. Reiniciar o servidor zera a contagem.
const JANELA_MS = 15 * 60 * 1000
const MAX_POR_CONTA = 5   // e-mail + IP
const MAX_POR_IP = 30     // qualquer e-mail, mesmo IP

interface Registro { falhas: number; inicio: number }
const registros = new Map<string, Registro>()

function atual(chave: string, agora: number): Registro | undefined {
  const r = registros.get(chave)
  if (r && agora - r.inicio > JANELA_MS) { registros.delete(chave); return undefined }
  return r
}

function chaves(ip: string, email: string): [string, number][] {
  return [[`c:${ip}|${email}`, MAX_POR_CONTA], [`i:${ip}`, MAX_POR_IP]]
}

// Minutos até poder tentar de novo, ou 0 se pode tentar agora.
export function minutosBloqueado(ip: string, email: string): number {
  const agora = Date.now()
  let espera = 0
  for (const [chave, max] of chaves(ip, email)) {
    const r = atual(chave, agora)
    if (r && r.falhas >= max) espera = Math.max(espera, r.inicio + JANELA_MS - agora)
  }
  return Math.ceil(espera / 60000)
}

export function registrarFalha(ip: string, email: string): void {
  const agora = Date.now()
  for (const [chave] of chaves(ip, email)) {
    const r = atual(chave, agora)
    if (r) r.falhas++
    else registros.set(chave, { falhas: 1, inicio: agora })
  }
  // Limpeza simples pra o mapa não crescer sem fim.
  if (registros.size > 10000) {
    for (const [chave, r] of registros) if (agora - r.inicio > JANELA_MS) registros.delete(chave)
  }
}

// Login certo zera a contagem da conta (a do IP continua valendo).
export function limparFalhas(ip: string, email: string): void {
  registros.delete(`c:${ip}|${email}`)
}
