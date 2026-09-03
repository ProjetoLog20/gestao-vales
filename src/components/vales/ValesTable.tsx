import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { MirroredScrollbar } from '@/components/ui/mirrored-scrollbar'
import { TituloFilterButton } from './TituloFilterButton'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from './StatusBadge'
import { PrazoBadge } from './PrazoBadge'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { PAGE_SIZE } from '@/lib/constants'
import { useMirroredScroll } from '@/hooks/useMirroredScroll'
import type { MapaResumo, Role } from '@/types'

interface ValesTableProps {
  data: MapaResumo[]
  total: number
  page: number
  loading: boolean
  onPageChange: (p: number) => void
  // A tratativa é sempre por MAPA (o número do vale pode mudar — ver
  // types/index.ts), então a seleção/clique na linha usa o mapa como chave.
  selectedMapa?: string | null
  onSelectMapa: (mapa: string) => void
  // Filtro pela coluna Título — um título de boleto agrupa vários
  // vales/mapas, então isso serve pra achar tudo que compõe um boleto.
  tituloFilter: string[]
  onTituloFilterChange: (v: string[]) => void
  // Repassado pro filtro de título escopar a busca pela unidade de quem
  // está logado (ver TituloFilterButton.tsx).
  caller: { role: Role; unidade: string | null }
}

// Colunas exibidas: Vale, Prazo, Status, Data, Mapa, Ajudante, Valor, Ação
// TP, Ação Ambev, Título — uma linha por MAPA (não mais por item, ver
// useVales.ts), com o valor somado de todos os itens. Ação TP/Ação Ambev
// ficam porque o time de TP precisa enxergar isso pra tratar no prazo do
// Promax — Ação TP é sempre 1 valor só (a transportadora reprova o vale
// inteiro, nunca por item); Ação Ambev pode vir combinada, ex.
// "Aprovado/Reprovado", quando a Ambev abona só parte dos itens (ver
// resumirAcoes em lib/vale-abono.ts). Prazo é o marcador de vencimento no
// Promax (ver PrazoBadge.tsx e lib/prazo.ts) — o cadastro de prazo por
// unidade fica dentro de Importação. Placa, Motorista, Item Tipo, Qtde
// Saída, Qtde Retorno e Item saíram daqui pra deixar a visão inicial mais
// limpa — continuam visíveis (por item) ao abrir a tratativa do mapa (ver
// TratativaPanel.tsx: card do topo + tabela "Itens do mapa"). O 2º ajudante
// também só aparece lá: aqui, quando existe, vira só uma bolinha "2" em
// cima do nome do 1º ajudante.
const COLS = 10

// Padding compacto (linha mais baixa que o padrão do componente Table) —
// aplicado em cada TableHead/TableCell porque o merge de classes (cn/
// tailwind-merge) só resolve conflito de padding de forma confiável no
// próprio elemento, não via seletor de descendente num ancestral.
const HEAD_CLS = 'text-center h-7 py-1'
const CELL_CLS = 'py-1'

export function ValesTable({ data, total, page, loading, onPageChange, selectedMapa, onSelectMapa, tituloFilter, onTituloFilterChange, caller }: ValesTableProps) {
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const { tableElRef, bodyScrollRef, topScrollRef, scrollWidth, handleTopScroll, handleBodyScroll } = useMirroredScroll()

  return (
    <div className="space-y-4">
      <MirroredScrollbar scrollRef={topScrollRef} scrollWidth={scrollWidth} onScroll={handleTopScroll} />

      <div className="rounded-md border bg-card">
        <Table ref={tableElRef} containerRef={bodyScrollRef} onContainerScroll={handleBodyScroll}>
          <TableHeader>
            <TableRow>
              <TableHead className={HEAD_CLS}>Vale</TableHead>
              <TableHead className={HEAD_CLS}>Prazo</TableHead>
              <TableHead className={HEAD_CLS}>Status</TableHead>
              <TableHead className={HEAD_CLS}>Data</TableHead>
              <TableHead className={HEAD_CLS}>Mapa</TableHead>
              <TableHead className={HEAD_CLS}>Ajudante</TableHead>
              <TableHead className={HEAD_CLS}>Valor</TableHead>
              <TableHead className={HEAD_CLS}>Ação TP</TableHead>
              <TableHead className={HEAD_CLS}>Ação Ambev</TableHead>
              <TableHead className={HEAD_CLS}>
                <span className="inline-flex items-center justify-center gap-1">
                  Título
                  <TituloFilterButton value={tituloFilter} onChange={onTituloFilterChange} caller={caller} />
                </span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading
              ? Array.from({ length: 10 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: COLS }).map((_, j) => (
                    <TableCell key={j} className={CELL_CLS}><Skeleton className="h-4 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
              : data.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={COLS} className="text-center text-muted-foreground py-8">
                      Nenhum vale encontrado
                    </TableCell>
                  </TableRow>
                )
                : data.map(resumo => {
                  const totalAbonado = resumo.abono === 'total'
                  const parcial = resumo.abono === 'parcial'
                  const status = totalAbonado ? 'abonado_ambev' : parcial ? 'parcial_ambev' : resumo.status
                  return (
                  <TableRow
                    key={resumo.mapa}
                    onClick={() => onSelectMapa(resumo.mapa)}
                    title="Abrir tratativa deste mapa"
                    className={cn(
                      'cursor-pointer',
                      totalAbonado && 'text-green-700 dark:text-green-400',
                      parcial && 'bg-teal-50/70 hover:bg-teal-50 dark:bg-teal-950/20 dark:hover:bg-teal-950/30',
                      resumo.status === 'em_analise' && !totalAbonado && !parcial && 'bg-blue-50/70 hover:bg-blue-50 dark:bg-blue-950/20 dark:hover:bg-blue-950/30',
                      resumo.status === 'absorvido' && !totalAbonado && !parcial && 'bg-red-50/70 hover:bg-red-50 dark:bg-red-950/20 dark:hover:bg-red-950/30',
                      resumo.mapa === selectedMapa && 'bg-primary/5 hover:bg-primary/10',
                    )}
                  >
                    <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{resumo.vale}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-center')}>
                      <PrazoBadge dataLimite={resumo.dataLimite} status={resumo.status} acaoTransportadora={resumo.acaoTransportadora} />
                    </TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-center')}>
                      <StatusBadge status={status} />
                    </TableCell>
                    <TableCell className={CELL_CLS}>{formatDate(resumo.data)}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{resumo.mapa}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'max-w-[160px]')}>
                      <span className="relative inline-flex max-w-full">
                        <span className="truncate text-sm">{resumo.ajudante1 ?? '—'}</span>
                        {resumo.ajudante2 && (
                          <span
                            className="absolute -top-2 -right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-blue-600 text-[9px] font-bold leading-none text-white ring-2 ring-card"
                            title={`2º ajudante: ${resumo.ajudante2}`}
                          >
                            2
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className={CELL_CLS}>{formatCurrency(resumo.valorTotal)}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-xs')}>{resumo.acaoTransportadora || '—'}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-xs')}>{resumo.acaoAmbev || '—'}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{resumo.titulo ?? '—'}</TableCell>
                  </TableRow>
                  )
                })
            }
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{total} vale{total !== 1 ? 's' : ''} encontrado{total !== 1 ? 's' : ''}</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(page - 1)}
            disabled={page === 0 || loading}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span>Pág. {page + 1} / {Math.max(1, totalPages)}</span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages - 1 || loading}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
