import { cn, formatCurrency, formatDate, hojeISO } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { NotaDebitoResumo } from '@/types'

interface NotaDebitoTableProps {
  data: NotaDebitoResumo[]
  loading: boolean
  selectedTitulo: string | null
  onSelectTitulo: (titulo: string) => void
}

const COLS = 5

export function NotaDebitoTable({ data, loading, selectedTitulo, onSelectTitulo }: NotaDebitoTableProps) {
  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Título</TableHead>
            <TableHead className="text-right">Mapas</TableHead>
            <TableHead className="text-right">Valor total</TableHead>
            <TableHead>Vencimento</TableHead>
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
                    Nenhum título encontrado
                  </TableCell>
                </TableRow>
              )
              : data.map(nd => {
                const vencida = nd.status === 'aberta' && !!nd.vencimento && nd.vencimento < hojeISO()
                return (
                <TableRow
                  key={nd.titulo}
                  onClick={() => onSelectTitulo(nd.titulo)}
                  title="Abrir detalhe desta Nota de Débito"
                  className={cn('cursor-pointer', nd.titulo === selectedTitulo && 'bg-primary/5 hover:bg-primary/10')}
                >
                  <TableCell className="font-mono text-xs">{nd.titulo}</TableCell>
                  <TableCell className="text-right">{nd.quantidadeMapas}</TableCell>
                  <TableCell className="text-right font-semibold">{formatCurrency(nd.valorTotal)}</TableCell>
                  <TableCell className={cn(vencida && 'text-red-600 dark:text-red-400 font-semibold')}>
                    {nd.vencimento ? formatDate(nd.vencimento) : '—'}
                    {vencida && ' (vencida)'}
                  </TableCell>
                  <TableCell>
                    <span className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
                      nd.status === 'aberta'
                        ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900'
                        : 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900',
                    )}>
                      {nd.status === 'aberta' ? 'Aberta' : 'Fechada'}
                    </span>
                  </TableCell>
                </TableRow>
                )
              })
          }
        </TableBody>
      </Table>
    </div>
  )
}
