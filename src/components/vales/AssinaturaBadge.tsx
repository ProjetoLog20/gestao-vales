import { cn } from '@/lib/utils'
import { ASSINATURA_OPTIONS } from '@/lib/constants'
import type { Assinatura } from '@/types'

const colorMap: Record<string, string> = {
  green:  'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900',
  orange: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900',
  red:    'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900',
  gray:   'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-700',
}

interface AssinaturaBadgeProps {
  assinatura: Assinatura
  className?: string
}

export function AssinaturaBadge({ assinatura, className }: AssinaturaBadgeProps) {
  const opt = ASSINATURA_OPTIONS.find(o => o.value === assinatura)
  const label = opt?.label ?? assinatura
  const color = colorMap[opt?.color ?? ''] ?? 'bg-gray-100 text-gray-800 border-gray-200'

  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', color, className)}>
      {label}
    </span>
  )
}
