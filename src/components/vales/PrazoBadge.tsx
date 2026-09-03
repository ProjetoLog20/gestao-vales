import { cn, formatDate } from '@/lib/utils'
import { prazoInfo } from '@/lib/prazo'
import type { ValeStatus } from '@/types'

interface PrazoBadgeProps {
  dataLimite: string | null
  status: ValeStatus
  // Ação Transportadora combinada do mapa (ver resumirAcoes em
  // lib/vale-abono.ts) — usada só pra saber se a TP já se posicionou.
  acaoTransportadora: string
  className?: string
}

// Marcador de prazo pra tratar o mapa no Promax antes dele aprovar sozinho e
// faturar a transportadora (ver lib/prazo.ts pro texto/cor). Só fica
// "quente" (amarelo/vermelho) enquanto o caso ainda está realmente aberto:
// status ainda pendente/em_analise E Ação TP ainda "Sem ação". Se qualquer
// um dos dois já foi resolvido — tratativa registrada, ou a TP já
// aprovou/reprovou — mostra em cinza: não é mais uma corrida contra o tempo.
export function PrazoBadge({ dataLimite, status, acaoTransportadora, className }: PrazoBadgeProps) {
  const info = prazoInfo(dataLimite)

  if (!info) {
    return (
      <span className={cn('text-xs text-muted-foreground', className)} title="Prazo não disponível (unidade sem prazo cadastrado, ou vale sem data de emissão)">
        —
      </span>
    )
  }

  const statusAberto = status === 'pendente' || status === 'em_analise'
  // String vazia (sem valor ainda) conta como "sem ação", igual "Sem ação".
  const tpJaAgiu = !!acaoTransportadora && acaoTransportadora !== 'Sem ação'
  const aberto = statusAberto && !tpJaAgiu
  const tom = aberto ? info.tom : 'gray'

  return (
    <span
      className={cn(
        'text-xs font-medium whitespace-nowrap',
        tom === 'red' && 'text-red-600 dark:text-red-400 font-semibold',
        tom === 'yellow' && 'text-yellow-700 dark:text-yellow-500 font-semibold',
        tom === 'gray' && 'text-muted-foreground',
        className,
      )}
      title={`Vence em ${formatDate(dataLimite)}${aberto ? '' : tpJaAgiu ? ' — Ação TP já definida' : ' — já tratado'}`}
    >
      {info.label}
    </span>
  )
}
