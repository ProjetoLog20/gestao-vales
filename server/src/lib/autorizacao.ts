import { db } from '../db.js'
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

// "mapa" sozinho NÃO é identificador único de um caso — o número é atribuído
// pelo Ambev/Promax e pode se repetir em unidades diferentes (ex.: Camaçari e
// Beltrão com o mesmo mapa). A chave real é o par (mapa, unidade). Isso monta
// a condição "(mapa = ? AND unidade = ?) OR (...)" pra operações em lote
// (exportar Ginfo, tratativa em lote, apagar selecionados) que recebem uma
// lista de casos — nunca usar só "mapa IN (...)"/"mapa = ANY(...)" nesses
// pontos.
export function condicaoCasosIn(casos: { mapa: string; unidade: string }[]): { sql: string; params: string[] } {
  if (casos.length === 0) return { sql: '1 = 0', params: [] }
  const sql = casos.map(() => '(mapa = ? AND unidade = ?)').join(' OR ')
  const params = casos.flatMap(c => [c.mapa, c.unidade])
  return { sql, params }
}
