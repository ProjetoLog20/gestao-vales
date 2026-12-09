import { useState } from 'react'
import { ArrowUp, ArrowDown, ArrowUpDown, X } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export interface RankingLinha {
  nome: string
  qtd: number
  valor: number
}

type Coluna = 'qtd' | 'valor'
type Direcao = 'asc' | 'desc'

interface RankingTableProps {
  titulo: string
  colunaNome: string // "Ajudante" ou "Motorista"
  outroColunaNome: string // nome da OUTRA tabela (ex.: "motoristas") — só pro texto do chip
  data: RankingLinha[]
  loading: boolean
  // Nome clicado NESTA tabela — realça a linha e dispara o filtro cruzado na
  // tabela ao lado (ver DashboardPage.tsx). Clicar de novo na mesma linha
  // desmarca (onSelecionar(null)).
  selecionado: string | null
  onSelecionar: (nome: string | null) => void
  // Nome selecionado NA OUTRA tabela — isso aqui é quem está narrowing ESTA
  // tabela (ex.: tabela de Motoristas mostra esse chip quando um ajudante
  // foi clicado do lado). Só exibição + botão de limpar.
  filtradoPor: string | null
}

const COLS = 3

// Clica no cabeçalho "Qtd. vales"/"Valor total" pra ordenar — clicar de novo
// na mesma coluna inverte (menor->maior / maior->menor), igual qualquer
// tabela com ordenação por coluna.
export function RankingTable({ titulo, colunaNome, outroColunaNome, data, loading, selecionado, onSelecionar, filtradoPor }: RankingTableProps) {
  const [coluna, setColuna] = useState<Coluna>('valor')
  const [direcao, setDirecao] = useState<Direcao>('desc')

  function alternarOrdenacao(c: Coluna) {
    if (c === coluna) setDirecao(d => (d === 'asc' ? 'desc' : 'asc'))
    else { setColuna(c); setDirecao('desc') }
  }

  const ordenados = [...data].sort((a, b) => {
    const diff = a[coluna] - b[coluna]
    return direcao === 'asc' ? diff : -diff
  })

  function IconeOrdenacao({ c }: { c: Coluna }) {
    if (c !== coluna) return <ArrowUpDown className="h-3 w-3 opacity-40" />
    return direcao === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
  }

  return (
    <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200/30 dark:border-gray-700/30 flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200">{titulo}</h2>
        {filtradoPor && (
          <button
            type="button"
            onClick={() => onSelecionar(null)}
            title={`Limpar filtro — mostrar todos os ${outroColunaNome}`}
            className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400 px-2 py-0.5 text-xs font-medium hover:bg-blue-200 dark:hover:bg-blue-950/60"
          >
            Só quem saiu com {filtradoPor}
            <X className="h-3 w-3" />
          </button>
        )}
        {!filtradoPor && selecionado && (
          <button
            type="button"
            onClick={() => onSelecionar(null)}
            className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-600 dark:bg-gray-700/40 dark:text-gray-300 px-2 py-0.5 text-xs font-medium hover:bg-gray-200 dark:hover:bg-gray-700/60"
          >
            Limpar seleção
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{colunaNome}</TableHead>
            <TableHead className="text-right cursor-pointer select-none" onClick={() => alternarOrdenacao('qtd')}>
              <span className="inline-flex items-center gap-1 justify-end w-full">Qtd. vales <IconeOrdenacao c="qtd" /></span>
            </TableHead>
            <TableHead className="text-right cursor-pointer select-none" onClick={() => alternarOrdenacao('valor')}>
              <span className="inline-flex items-center gap-1 justify-end w-full">Valor total <IconeOrdenacao c="valor" /></span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading
            ? Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                {Array.from({ length: COLS }).map((_, j) => <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>)}
              </TableRow>
            ))
            : ordenados.length === 0
              ? (
                <TableRow>
                  <TableCell colSpan={COLS} className="text-center text-muted-foreground py-8">
                    Nenhum dado encontrado
                  </TableCell>
                </TableRow>
              )
              : ordenados.map(l => (
                <TableRow
                  key={l.nome}
                  onClick={() => onSelecionar(selecionado === l.nome ? null : l.nome)}
                  title={`Ver só os ${outroColunaNome} que saíram com ${l.nome}`}
                  className={cn('cursor-pointer', selecionado === l.nome && 'bg-primary/10 hover:bg-primary/15')}
                >
                  <TableCell className="font-medium">{l.nome}</TableCell>
                  <TableCell className="text-right">{l.qtd}</TableCell>
                  <TableCell className="text-right font-semibold">{formatCurrency(l.valor)}</TableCell>
                </TableRow>
              ))
          }
        </TableBody>
      </Table>
    </div>
  )
}
