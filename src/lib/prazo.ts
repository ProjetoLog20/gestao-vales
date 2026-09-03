import { diffDiasISO, hojeISO } from './utils'

export type PrazoTom = 'gray' | 'yellow' | 'red'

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
