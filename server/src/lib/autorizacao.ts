import { db, type Consulta } from '../db.js'
import { HttpError } from './rota.js'
import type { Caller } from '../types.js'

export async function buscarUnidadesDoUsuario(usuarioId: string): Promise<string[]> {
  const rows = await db.all<{ unidade: string }>('SELECT unidade FROM usuario_unidades WHERE usuario_id = ? ORDER BY unidade', usuarioId)
  return rows.map(r => r.unidade)
}

// Único lugar que decide "esse caller pode tocar nesse registro de
// unidade?" — usado por toda rota que lê/escreve um mapa específico
// (tratativas, assinatura, correção de pessoa). Centralizado de propósito:
// basta uma rota esquecer de chamar isso pra abrir um buraco de "unidade A
// lê/edita vale da B". Um usuário pode ter MAIS DE UMA unidade liberada —
// basta o registro pertencer a QUALQUER uma delas.
export function assertUnidadeOwnership(caller: Caller, unidadeDoRegistro: string): void {
  if (caller.role === 'admin') return
  if (caller.unidades.includes(unidadeDoRegistro)) return
  throw new HttpError(403, 'Esse vale não pertence à sua unidade.')
}

// "unidade" só pode usar uma das próprias unidades; admin qualquer uma.
export function assertPodeUsarUnidade(caller: Caller, unidade: string, mensagem = 'Essa unidade não é sua.'): void {
  if (caller.role !== 'admin' && !caller.unidades.includes(unidade)) throw new HttpError(403, mensagem)
}

// Unidade dona de um mapa (todas as linhas do mapa têm a mesma) — undefined
// se o mapa não existe.
export async function unidadeDoMapa(mapa: string, c: Consulta = db): Promise<string | undefined> {
  const row = await c.get<{ unidade: string }>('SELECT unidade FROM vales WHERE mapa = ? LIMIT 1', mapa)
  return row?.unidade
}

// Idem, mas pra decidir o WHERE de uma LISTAGEM: admin não restringe,
// "unidade" só pode listar as PRÓPRIAS — devolve a lista, ou null se não
// deve restringir (admin).
export function unidadeParaFiltro(caller: Caller): string[] | null {
  return caller.role === 'admin' ? null : caller.unidades
}

// Monta a condição SQL "unidade IN (...)" a partir da lista devolvida por
// unidadeParaFiltro. Lista vazia (usuário sem nenhuma unidade liberada
// ainda) usa "1 = 0" pra nunca bater em nada.
export function condicaoUnidadeIn(unidades: string[]): { sql: string; params: string[] } {
  if (unidades.length === 0) return { sql: '1 = 0', params: [] }
  return { sql: `unidade IN (${unidades.map(() => '?').join(',')})`, params: unidades }
}
