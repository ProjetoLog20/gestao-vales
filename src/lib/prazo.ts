import { diffDiasISO, hojeISO } from './utils'
import type { ValeStatus } from '@/types'

export type PrazoTom = 'gray' | 'yellow' | 'red'

// Só é uma corrida contra o tempo de verdade enquanto o caso ainda está
// realmente aberto: status ainda pendente/em_analise E Ação TP ainda "Sem
// ação" (ver PrazoBadge.tsx). Extraído pra reusar no Dashboard (alerta
// agregado de vencimento) sem duplicar a regra.
export function prazoAberto(status: ValeStatus, acaoTransportadora: string): boolean {
  const statusAberto = status === 'pendente' || status === 'em_analise'
  // String vazia (sem valor ainda) conta como "sem ação", igual "Sem ação".
  const tpJaAgiu = !!acaoTransportadora && acaoTransportadora !== 'Sem ação'
  return statusAberto && !tpJaAgiu
}

export interface PrazoInfo {
  label: string
  tom: PrazoTom
}

// Texto/cor do marcador de prazo (ver MapaResumo.dataLimite em
// types/index.ts) — regra pedida: cinza mostrando os dias que faltam,
// "Amanhã" em amarelo na véspera do vencimento, "Hoje" em vermelho no dia,
// e (não pedido explicitamente, mas necessário) "Vencido" em vermelho se já
// passou — sem isso, um caso esquecido ficaria com a mesma cor de "Hoje"
// pra sempre, escondendo que já é tarde.
export function prazoInfo(dataLimite: string | null): PrazoInfo | null {
  if (!dataLimite) return null
  const dias = diffDiasISO(hojeISO(), dataLimite)
  if (dias < 0) return { label: 'Vencido', tom: 'red' }
  if (dias === 0) return { label: 'Hoje', tom: 'red' }
  if (dias === 1) return { label: 'Amanhã', tom: 'yellow' }
  return { label: `${dias} dias`, tom: 'gray' }
}
