import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { MirroredScrollbar } from '@/components/ui/mirrored-scrollbar'
import { useMirroredScroll } from '@/hooks/useMirroredScroll'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { ParsedVale } from '@/lib/xlsx-parser'

interface ImportPreviewTableProps {
  rows: ParsedVale[]
  maxRows?: number
}

// Mesmo padding compacto usado em ValesTable.tsx.
const HEAD_CLS = 'h-7 py-1'
const CELL_CLS = 'py-1'

export function ImportPreviewTable({ rows, maxRows = 20 }: ImportPreviewTableProps) {
  const preview = rows.slice(0, maxRows)
  const { tableElRef, bodyScrollRef, topScrollRef, scrollWidth, handleTopScroll, handleBodyScroll } = useMirroredScroll()

  return (
    <div>
      <MirroredScrollbar scrollRef={topScrollRef} scrollWidth={scrollWidth} onScroll={handleTopScroll} className="mx-px" />
      <div className="rounded-md border overflow-y-auto max-h-72">
        <Table ref={tableElRef} containerRef={bodyScrollRef} onContainerScroll={handleBodyScroll}>
          <TableHeader>
            <TableRow>
              <TableHead className={HEAD_CLS}>Vale</TableHead>
              <TableHead className={HEAD_CLS}>Data</TableHead>
              <TableHead className={HEAD_CLS}>Mapa</TableHead>
              <TableHead className={HEAD_CLS}>Placa</TableHead>
              <TableHead className={HEAD_CLS}>Motorista</TableHead>
              <TableHead className={HEAD_CLS}>Item</TableHead>
              <TableHead className={HEAD_CLS}>Valor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.map((row, i) => (
              <TableRow key={i}>
                <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{row.vale}</TableCell>
                <TableCell className={CELL_CLS}>{formatDate(row.data)}</TableCell>
                <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{row.mapa}</TableCell>
                <TableCell className={cn(CELL_CLS, 'font-mono')}>{row.placa}</TableCell>
                <TableCell className={cn(CELL_CLS, 'text-xs')}>{row.motorista}</TableCell>
                <TableCell className={cn(CELL_CLS, 'max-w-[220px] truncate text-xs')}>{row.item}</TableCell>
                <TableCell className={CELL_CLS}>{formatCurrency(row.valor)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length > maxRows && (
          <p className="text-center text-xs text-muted-foreground py-2">
            Mostrando {maxRows} de {rows.length} linhas
          </p>
        )}
      </div>
    </div>
  )
}
