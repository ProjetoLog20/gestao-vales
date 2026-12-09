import { db } from '../db.js'
import { HttpError } from './rota.js'
import type { Caller } from '../types.js'

export function buscarUnidadesDoUsuario(usuarioId: string): string[] {
  const rows = db.prepare('SELECT unidade FROM usuario_unidades WHERE usuario_id = ? ORDER BY unidade')
    .all(usuarioId) as { unidade: string }[]
  return rows.map(r => r.unidade)
}

// Único lugar que decide "esse caller pode tocar nesse registro de
// unidade?" — usado por toda rota que lê/escreve um mapa específico
// (tratativas, assinatura, correção de pessoa). Centralizado de propósito:
// é exatamente o tipo de checagem que o firestore.rules garantia sozinho
// antes (ver plano) — sem um substituto central, basta uma rota esquecer
// de chamar isso pra abrir um buraco de "unidade A lê/edita vale da B".
// Um usuário pode ter MAIS DE UMA unidade liberada (ver Caller.unidades) —
// basta o registro pertencer a QUALQUER uma delas.
export function assertUnidadeOwnership(caller: Caller, unidadeDoRegistro: string): void {
  if (caller.role === 'admin') return
  if (caller.unidades.includes(unidadeDoRegistro)) return
  throw new HttpError(403, 'Esse vale não pertence à sua unidade.')
}

// Idem, mas pra decidir o WHERE de uma LISTAGEM: admin não restringe,
// "unidade" só pode listar as PRÓPRIAS (ver condicaoUnidadeIn abaixo pra
// montar o SQL) — devolve a lista, ou null se não deve restringir (admin).
export function unidadeParaFiltro(caller: Caller): string[] | null {
  return caller.role === 'admin' ? null : caller.unidades
}

// Monta a condição SQL "unidade IN (...)" a partir da lista devolvida por
// unidadeParaFiltro. Lista vazia (usuário sem nenhuma unidade liberada
// ainda) usa "0 = 1" pra nunca bater em nada — `IN ()` vazio é erro de
// sintaxe no SQLite, não "nenhum resultado".
export function condicaoUnidadeIn(unidades: string[]): { sql: string; params: string[] } {
  if (unidades.length === 0) return { sql: '0 = 1', params: [] }
  return { sql: `unidade IN (${unidades.map(() => '?').join(',')})`, params: unidades }
}
