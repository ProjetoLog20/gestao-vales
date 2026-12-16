import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { MirroredScrollbar } from '@/components/ui/mirrored-scrollbar'
import { TituloFilterButton } from './TituloFilterButton'
import { AcaoFilterButton } from './AcaoFilterButton'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from './StatusBadge'
import { AssinaturaBadge } from './AssinaturaBadge'
import { GinfoBadge } from './GinfoBadge'
import { PrazoBadge } from './PrazoBadge'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { PAGE_SIZE, ACAO_OPTIONS } from '@/lib/constants'
import { useMirroredScroll } from '@/hooks/useMirroredScroll'
import { fetchFreteiros } from '@/lib/db'
import { assinaturaEfetiva } from '@/lib/vale-abono'
import { chaveCaso } from '@/lib/caso-key'
import type { MapaResumo, Role } from '@/types'

interface ValesTableProps {
  data: MapaResumo[]
  total: number
  page: number
  loading: boolean
  onPageChange: (p: number) => void
  // Caso = (mapa, unidade) — "mapa" sozinho pode coincidir entre unidades
  // diferentes (ver lib/caso-key.ts), por isso sempre viaja em par.
  selectedMapa?: string | null
  selectedUnidade?: string | null
  onSelectMapa: (mapa: string, unidade: string) => void
  // Filtro pela coluna Título — um título de boleto agrupa vários
  // vales/mapas, então isso serve pra achar tudo que compõe um boleto.
  tituloFilter: string[]
  onTituloFilterChange: (v: string[]) => void
  // Filtro de funil nas colunas Ação TP/Ação Ambev (ver AcaoFilterButton.tsx)
  // — mesma ideia do título, mas domínio fechado (não precisa de unidade em
  // foco pra buscar nada).
  acaoTpFilter: string[]
  onAcaoTpFilterChange: (v: string[]) => void
  acaoAmbevFilter: string[]
  onAcaoAmbevFilterChange: (v: string[]) => void
  caller: { role: Role; unidades: string[] }
  // "Unidade em foco" da tela (ver cicloUnidade em ValesPage.tsx) — repassado
  // pro filtro de título, que só busca título de UMA unidade por vez (ver
  // TituloFilterButton.tsx).
  unidadeEmFoco: string | null
  // Seleção pra exportação em massa pro Ginfo (ver lib/ginfo-export.ts e
  // ValesPage.tsx) — chaveada por (mapa, unidade), ver lib/caso-key.ts.
  selected: Set<string>
  onToggleSelect: (mapa: string, unidade: string) => void
  onToggleSelectAll: () => void
}

// Colunas exibidas: Vale, Prazo, Status, Data, Mapa, Motorista, Ajudante,
// Valor, Ação TP, Ação Ambev, Assinatura, Título — uma linha por MAPA (não
// mais por item, ver useVales.ts), com o valor somado de todos os itens.
// Assinatura é a autorização de desconto (ver Assinatura em types/index.ts)
// — mostra o valor EFETIVO (força "N/A" se o mapa está Abonado
// Ambev/Absorvido, igual o próprio badge de Status acima faz); editar é só
// na tratativa (TratativaPanel), não direto na tabela. Ação TP/Ação Ambev
// ficam porque o time de TP precisa enxergar isso pra tratar no prazo do
// Promax — Ação TP é sempre 1 valor só (a transportadora reprova o vale
// inteiro, nunca por item); Ação Ambev pode vir combinada, ex.
// "Aprovado/Reprovado", quando a Ambev abona só parte dos itens (ver
// resumirAcoes em lib/vale-abono.ts). Prazo é o marcador de vencimento no
// Promax (ver PrazoBadge.tsx e lib/prazo.ts) — o cadastro de prazo por
// unidade fica dentro de Importação. Placa, Item Tipo, Qtde Saída, Qtde
// Retorno e Item saíram daqui pra deixar a visão inicial mais limpa —
// continuam visíveis (por item) ao abrir a tratativa do mapa (ver
// TratativaPanel.tsx: card do topo + tabela "Itens do mapa"). A placa em si
// não vira coluna, mas sinaliza o selo "AG" ao lado do nº do vale quando bate
// com uma placa cadastrada como freteiro (ver tela Cadastro). Motorista e
// Ajudante usam a mesma largura (max-w-[160px]) pra não poluir — o 2º
// ajudante, quando existe, vira só uma bolinha "2" em cima do nome do 1º.
const COLS_BASE = 14

// Padding compacto (linha mais baixa que o padrão do componente Table) —
// aplicado em cada TableHead/TableCell porque o merge de classes (cn/
// tailwind-merge) só resolve conflito de padding de forma confiável no
// próprio elemento, não via seletor de descendente num ancestral.
const HEAD_CLS = 'text-center h-7 py-1'
const CELL_CLS = 'py-1'

export function ValesTable({ data, total, page, loading, onPageChange, selectedMapa, selectedUnidade, onSelectMapa, tituloFilter, onTituloFilterChange, acaoTpFilter, onAcaoTpFilterChange, acaoAmbevFilter, onAcaoAmbevFilterChange, caller, unidadeEmFoco, selected, onToggleSelect, onToggleSelectAll }: ValesTableProps) {
  const isAdmin = caller.role === 'admin'
  // Coluna Unidade só faz sentido quando a tela pode misturar mais de uma
  // (admin sempre; "unidade" só quando tem 2+ unidades liberadas — ver
  // AuthContext/UsuariosPage) — com só 1, é sempre a mesma em toda linha.
  const mostrarColunaUnidade = isAdmin || caller.unidades.length > 1
  const COLS = mostrarColunaUnidade ? COLS_BASE + 1 : COLS_BASE
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const todosVisiveisSelecionados = data.length > 0 && data.every(r => selected.has(chaveCaso(r.mapa, r.unidade)))
  const { tableElRef, bodyScrollRef, topScrollRef, scrollWidth, handleTopScroll, handleBodyScroll } = useMirroredScroll()

  // Placas cadastradas como freteiro (ver tela Cadastro) — busca só 1x (lista
  // pequena, cadastro manual), pra sinalizar o selo "AG" ao lado do vale sem
  // precisar de coluna nova. Igual ao TituloFilterButton, não refaz a busca
  // a cada render.
  const [placasFreteiro, setPlacasFreteiro] = useState<Set<string>>(new Set())
  useEffect(() => {
    fetchFreteiros().then(fs => setPlacasFreteiro(new Set(fs.map(f => f.placa))))
  }, [])

  return (
    <div className="space-y-4">
      <MirroredScrollbar scrollRef={topScrollRef} scrollWidth={scrollWidth} onScroll={handleTopScroll} />

      <div className="rounded-md border bg-card">
        <Table ref={tableElRef} containerRef={bodyScrollRef} onContainerScroll={handleBodyScroll}>
          <TableHeader>
            <TableRow>
              <TableHead className={cn(HEAD_CLS, 'w-8')}>
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-blue-600"
                  checked={todosVisiveisSelecionados}
                  onChange={onToggleSelectAll}
                  onClick={e => e.stopPropagation()}
                  title="Selecionar todos os vales desta página"
                />
              </TableHead>
              <TableHead className={HEAD_CLS}>Vale</TableHead>
              <TableHead className={HEAD_CLS}>Prazo</TableHead>
              <TableHead className={HEAD_CLS}>Status</TableHead>
              <TableHead className={HEAD_CLS}>Data</TableHead>
              <TableHead className={HEAD_CLS}>Mapa</TableHead>
              {mostrarColunaUnidade && <TableHead className={HEAD_CLS}>Unidade</TableHead>}
              <TableHead className={HEAD_CLS}>Motorista</TableHead>
              <TableHead className={HEAD_CLS}>Ajudante</TableHead>
              <TableHead className={HEAD_CLS}>Valor</TableHead>
              <TableHead className={HEAD_CLS}>
                <span className="inline-flex items-center justify-center gap-1">
                  Ação TP
                  <AcaoFilterButton title="Filtrar por Ação TP" options={ACAO_OPTIONS} value={acaoTpFilter} onChange={onAcaoTpFilterChange} />
                </span>
              </TableHead>
              <TableHead className={HEAD_CLS}>
                <span className="inline-flex items-center justify-center gap-1">
                  Ação Ambev
                  <AcaoFilterButton title="Filtrar por Ação Ambev" options={ACAO_OPTIONS} value={acaoAmbevFilter} onChange={onAcaoAmbevFilterChange} />
                </span>
              </TableHead>
              <TableHead className={HEAD_CLS}>Assinatura</TableHead>
              <TableHead className={HEAD_CLS}>Ginfo</TableHead>
              <TableHead className={HEAD_CLS}>
                <span className="inline-flex items-center justify-center gap-1">
                  Título
                  <TituloFilterButton value={tituloFilter} onChange={onTituloFilterChange} unidade={unidadeEmFoco} />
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
                  // Assinatura EFETIVA (ver lib/vale-abono.ts) — mesma conta
                  // usada no filtro (useVales.ts) e na tratativa
                  // (TratativaPanel.tsx): Abonado Ambev, Absorvido ou placa
                  // de freteiro cadastrado nunca precisam de assinatura.
                  const assinatura = assinaturaEfetiva({
                    abono: resumo.abono, status: resumo.status, assinatura: resumo.assinatura, placa: resumo.placa, placasFreteiro,
                  })
                  return (
                  <TableRow
                    key={chaveCaso(resumo.mapa, resumo.unidade)}
                    onClick={() => onSelectMapa(resumo.mapa, resumo.unidade)}
                    title="Abrir tratativa deste mapa"
                    className={cn(
                      'cursor-pointer',
                      totalAbonado && 'text-green-700 dark:text-green-400',
                      parcial && 'bg-teal-50/70 hover:bg-teal-50 dark:bg-teal-950/20 dark:hover:bg-teal-950/30',
                      resumo.status === 'em_analise' && !totalAbonado && !parcial && 'bg-blue-50/70 hover:bg-blue-50 dark:bg-blue-950/20 dark:hover:bg-blue-950/30',
                      resumo.status === 'absorvido' && !totalAbonado && !parcial && 'bg-red-50/70 hover:bg-red-50 dark:bg-red-950/20 dark:hover:bg-red-950/30',
                      resumo.mapa === selectedMapa && resumo.unidade === selectedUnidade && 'bg-primary/5 hover:bg-primary/10',
                    )}
                  >
                    <TableCell className={cn(CELL_CLS, 'w-8')}>
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-blue-600"
                        checked={selected.has(chaveCaso(resumo.mapa, resumo.unidade))}
                        onChange={() => onToggleSelect(resumo.mapa, resumo.unidade)}
                        onClick={e => e.stopPropagation()}
                      />
                    </TableCell>
                    <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>
                      <span className="inline-flex items-center gap-1">
                        {resumo.vale}
                        {placasFreteiro.has(resumo.placa) && (
                          <span
                            className="inline-flex items-center justify-center rounded-full bg-amber-500 px-1 h-3.5 min-w-[1.1rem] text-[9px] font-bold leading-none text-white"
                            title={`Freteiro (placa ${resumo.placa})`}
                          >
                            AG
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-center')}>
                      <PrazoBadge dataLimite={resumo.dataLimite} status={resumo.status} acaoTransportadora={resumo.acaoTransportadora} />
                    </TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-center')}>
                      <StatusBadge status={status} isFreteiro={placasFreteiro.has(resumo.placa)} />
                    </TableCell>
                    <TableCell className={CELL_CLS}>{formatDate(resumo.data)}</TableCell>
                    <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{resumo.mapa}</TableCell>
                    {mostrarColunaUnidade && <TableCell className={cn(CELL_CLS, 'text-xs')}>{resumo.unidade}</TableCell>}
                    <TableCell className={cn(CELL_CLS, 'max-w-[160px]')}>
                      <span className="truncate text-sm block">{resumo.motorista}</span>
                    </TableCell>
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
                    <TableCell className={cn(CELL_CLS, 'text-center')}>
                      <AssinaturaBadge assinatura={assinatura} />
                    </TableCell>
                    <TableCell className={cn(CELL_CLS, 'text-center')}>
                      <GinfoBadge lancado={resumo.lancadoGinfo} abonadoAmbev={totalAbonado} />
                    </TableCell>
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
