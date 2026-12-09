import { cn } from '@/lib/utils'

interface GinfoBadgeProps {
  lancado: boolean
  // true quando o mapa está 100% Abonado Ambev (ver lib/vale-abono.ts) — a
  // Ambev não cobrou nada, então não existe lançamento a fazer no Ginfo pra
  // esse mapa (mesmo motivo que já exclui esses mapas do export em massa,
  // ver lib/ginfo-export.ts). Mostra "N/A" nesse caso, ignorando `lancado`.
  abonadoAmbev?: boolean
  className?: string
}

// Sinaliza se o mapa já foi lançado no Ginfo (sistema que gera o termo de
// desconto pra colher assinatura — ver lib/ginfo-export.ts). Marcado
// automaticamente ao exportar os vales selecionados; editável à mão na
// tratativa (TratativaPanel.tsx) pra corrigir um lançamento feito antes
// dessa tela existir, ou desfazer um engano.
export function GinfoBadge({ lancado, abonadoAmbev, className }: GinfoBadgeProps) {
  if (abonadoAmbev) {
    return (
      <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-700', className)}>
        N/A
      </span>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        lancado
          ? 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900'
          : 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-700',
        className,
      )}
    >
      {lancado ? 'Lançado' : 'Pendente'}
    </span>
  )
}
