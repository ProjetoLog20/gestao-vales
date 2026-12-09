import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export interface FarolLinha {
  ajudante: string
  nok: number
  ginfoPendente: number
}

interface FarolPendenciasTableProps {
  data: FarolLinha[]
  loading: boolean
}

const COLS = 3

export function FarolPendenciasTable({ data, loading }: FarolPendenciasTableProps) {
  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Ajudante</TableHead>
            <TableHead className="text-right">Falta pegar assinatura</TableHead>
            <TableHead className="text-right">Falta lançar no Ginfo</TableHead>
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
                    Nenhuma pendência encontrada
                  </TableCell>
                </TableRow>
              )
              : data.map(l => (
                <TableRow key={l.ajudante}>
                  <TableCell className="font-medium">{l.ajudante}</TableCell>
                  <TableCell className={cn('text-right font-semibold', l.nok > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-muted-foreground')}>
                    {l.nok}
                  </TableCell>
                  <TableCell className={cn('text-right font-semibold', l.ginfoPendente > 0 ? 'text-gray-700 dark:text-gray-300' : 'text-muted-foreground')}>
                    {l.ginfoPendente}
                  </TableCell>
                </TableRow>
              ))
          }
        </TableBody>
      </Table>
    </div>
  )
}
