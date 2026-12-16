import { cn, diffDiasISO, formatCurrency, formatDate, hojeISO } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { AbonoFuturoResumo } from '@/types'

interface AbonoFuturoTableProps {
  data: AbonoFuturoResumo[]
  loading: boolean
  selectedMapa: string | null
  selectedUnidade: string | null
  // "mapa" sozinho não identifica um caso (ver lib/caso-key.ts) — sempre
  // repassa a unidade da linha clicada junto.
  onSelectMapa: (mapa: string, unidade: string) => void
}

const COLS = 10

// Só faz sentido "envelhecer" enquanto está aberto — uma vez encerrado, não
// é mais uma pendência a priorizar (ver pedido: destacar os saldos mais
// antigos sem recuperação). `criadoEm` vem com hora (ISO completo), por
// isso corta só a data antes de usar diffDiasISO (que espera YYYY-MM-DD).
function diasEmAberto(criadoEm: string): number {
  return diffDiasISO(criadoEm.split('T')[0], hojeISO())
}

export function AbonoFuturoTable({ data, loading, selectedMapa, selectedUnidade, onSelectMapa }: AbonoFuturoTableProps) {
  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Mapa</TableHead>
            <TableHead>Vale</TableHead>
            <TableHead>Placa</TableHead>
            <TableHead>Motorista</TableHead>
            <TableHead>Data</TableHead>
            <TableHead className="text-right">Valor indevido</TableHead>
            <TableHead className="text-right">Recuperado</TableHead>
            <TableHead className="text-right">Saldo pendente</TableHead>
            <TableHead className="text-right">Dias em aberto</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                {Array.from({ length: COLS }).map((_, j) => (
                  <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>
                ))}
              </TableRow>
            ))
            : data.length === 0
              ? (
                <TableRow>
                  <TableCell colSpan={COLS} className="text-center text-muted-foreground py-8">
                    Nenhum abono futuro encontrado
                  </TableCell>
                </TableRow>
              )
              : data.map(a => (
                <TableRow
                  key={a.id}
                  onClick={() => onSelectMapa(a.mapa, a.unidade)}
                  title="Abrir detalhe deste abono futuro"
                  className={cn('cursor-pointer', a.mapa === selectedMapa && a.unidade === selectedUnidade && 'bg-primary/5 hover:bg-primary/10')}
                >
                  <TableCell className="font-mono text-xs">{a.mapa}</TableCell>
                  <TableCell className="font-mono text-xs">{a.vale ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{a.placa ?? '—'}</TableCell>
                  <TableCell className="max-w-[160px] truncate">{a.motorista ?? '—'}</TableCell>
                  <TableCell>{formatDate(a.data)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(a.valorIndevido)}</TableCell>
                  <TableCell className="text-right text-green-700 dark:text-green-400">{formatCurrency(a.valorRecuperado)}</TableCell>
                  <TableCell className={cn('text-right font-semibold', a.saldoPendente > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-green-600 dark:text-green-400')}>
                    {formatCurrency(a.saldoPendente)}
                  </TableCell>
                  <TableCell className="text-right">
                    {a.status === 'aberto'
                      ? (() => {
                        const dias = diasEmAberto(a.criadoEm)
                        return (
                          <span className={cn(
                            'font-semibold',
                            dias > 30 ? 'text-red-600 dark:text-red-400' : dias > 15 ? 'text-orange-600 dark:text-orange-400' : 'text-muted-foreground',
                          )}>
                            {dias}
                          </span>
                        )
                      })()
                      : <span className="text-muted-foreground">—</span>
                    }
                  </TableCell>
                  <TableCell>
                    <span className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
                      a.status === 'aberto'
                        ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900'
                        : 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-700',
                    )}>
                      {a.status === 'aberto' ? 'Aberto' : 'Encerrado'}
                    </span>
                  </TableCell>
                </TableRow>
              ))
          }
        </TableBody>
      </Table>
    </div>
  )
}
