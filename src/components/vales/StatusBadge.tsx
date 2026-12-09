import { cn } from '@/lib/utils'
import { VALE_STATUS_OPTIONS } from '@/lib/constants'
import type { ValeStatus } from '@/types'

const colorMap: Record<string, string> = {
  yellow: 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-400 dark:border-yellow-900',
  blue:   'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-900',
  green:  'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900',
  orange: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900',
  red:    'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900',
  teal:   'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-400 dark:border-teal-900',
  purple: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-900',
  gray:   'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-700',
}

// "parcial_ambev" (mapa com abono misto — ver lib/vale-abono.ts) não entra
// em ValeStatus porque nunca é gravado, só calculado na hora de exibir.
interface StatusBadgeProps {
  status: ValeStatus | 'parcial_ambev'
  // true quando a placa do mapa é de freteiro cadastrado (ver Freteiro em
  // types/index.ts) — freteiro não é descontado em folha (RPA), então o
  // status "tratado" mostra "Desconto RPA" em vez de "Desconto Equipe"
  // nesse caso. Só troca o rótulo exibido; o valor gravado continua
  // "tratado" dos dois jeitos.
  isFreteiro?: boolean
  className?: string
}

export function StatusBadge({ status, isFreteiro, className }: StatusBadgeProps) {
  const opt = VALE_STATUS_OPTIONS.find(o => o.value === status)
  const label = status === 'tratado' && isFreteiro ? 'Desconto RPA' : opt?.label ?? status
  const color = colorMap[opt?.color ?? ''] ?? 'bg-gray-100 text-gray-800 border-gray-200'

  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', color, className)}>
      {label}
    </span>
  )
}
