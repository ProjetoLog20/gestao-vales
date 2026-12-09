import type { Colaborador } from '@/types'

// Remove acentos e caixa pra comparar função de forma resistente a grafia
// (ex.: "Distribuição"/"Distribuicao"/"DISTRIBUIÇÃO" tudo vira a mesma
// coisa). Diferente do normalizeHeader de xlsx-parser.ts — aqui é sobre
// valor de célula (função do colaborador), não cabeçalho, então não tem o
// problema de encoding corrompido: só precisa ignorar acento/caixa mesmo.
function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
}

// Só função que contenha "motorista" ou "manobrista".
export function ehMotorista(funcao: string): boolean {
  const f = norm(funcao)
  return f.includes('MOTORISTA') || f.includes('MANOBRISTA')
}

// Motorista/manobrista + qualquer função com "ajudante" no nome (não só
// "ajudante de distribuição" — o Promax grava isso de jeitos diferentes
// dependendo da unidade, ex. só "Ajudante", "Ajudante de Carga" etc., e
// restringir demais deixava a lista de ajudante vazia mesmo com o cadastro
// importado).
export function ehAjudante(funcao: string): boolean {
  const f = norm(funcao)
  return f.includes('MOTORISTA') || f.includes('MANOBRISTA') || f.includes('AJUDANTE')
}

export function colaboradoresMotoristas(todos: Colaborador[]): Colaborador[] {
  return todos.filter(c => ehMotorista(c.funcao)).sort((a, b) => a.nome.localeCompare(b.nome))
}

export function colaboradoresAjudantes(todos: Colaborador[]): Colaborador[] {
  return todos.filter(c => ehAjudante(c.funcao)).sort((a, b) => a.nome.localeCompare(b.nome))
}
