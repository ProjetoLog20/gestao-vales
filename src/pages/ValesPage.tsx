import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { History, ListFilter } from 'lucide-react'
import { useVales } from '@/hooks/useVales'
import { useAuth } from '@/context/AuthContext'
import { ValesFilters } from '@/components/vales/ValesFilters'
import { ValesTable } from '@/components/vales/ValesTable'
import { TratativaPanel } from '@/components/vales/TratativaPanel'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import { primeiroDiaMesISO, hojeISO } from '@/lib/utils'
import type { ValesFilter, ValeStatus } from '@/types'

function filtersFromParams(params: URLSearchParams): ValesFilter {
  const f: ValesFilter = {}
  if (params.get('vale'))      f.vale      = params.get('vale')!
  if (params.get('status'))    f.status    = params.get('status') as ValeStatus
  if (params.get('mapa'))      f.mapa      = params.get('mapa')!
  if (params.get('placa'))     f.placa     = params.get('placa')!
  if (params.get('motorista')) f.motorista = params.get('motorista')!
  if (params.get('dateFrom'))  f.dateFrom  = params.get('dateFrom')!
  if (params.get('dateTo'))    f.dateTo    = params.get('dateTo')!
  const titulos = params.getAll('titulo')
  if (titulos.length > 0)      f.titulos   = titulos
  return f
}

function filtersToParams(filters: ValesFilter, page: number, selected: string | null, historico: boolean): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.vale)      params.set('vale', filters.vale)
  if (filters.status)    params.set('status', filters.status)
  if (filters.mapa)      params.set('mapa', filters.mapa)
  if (filters.placa)     params.set('placa', filters.placa)
  if (filters.motorista) params.set('motorista', filters.motorista)
  if (filters.dateFrom)  params.set('dateFrom', filters.dateFrom)
  if (filters.dateTo)    params.set('dateTo', filters.dateTo)
  filters.titulos?.forEach(t => params.append('titulo', t))
  if (page > 0)          params.set('page', String(page))
  if (selected)          params.set('selected', selected)
  if (historico)         params.set('historico', '1')
  return params
}

export function ValesPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const filters = useMemo(() => filtersFromParams(searchParams), [
    searchParams.get('vale'),
    searchParams.get('status'),
    searchParams.get('mapa'),
    searchParams.get('placa'),
    searchParams.get('motorista'),
    searchParams.get('dateFrom'),
    searchParams.get('dateTo'),
    searchParams.getAll('titulo').join(','),
  ])
  const page = parseInt(searchParams.get('page') ?? '0', 10)
  // Seleção é sempre por MAPA (chave estável — ver types/index.ts).
  const selectedMapa = searchParams.get('selected')
  // Por padrão só carrega os casos ainda em aberto (Pendente/Em Análise) —
  // é bem mais leve (menos leitura no Firestore, ver README) e o que já foi
  // tratado raramente precisa ser revisitado no dia a dia. "Ver histórico
  // completo" troca pra ver tudo, inclusive já resolvido.
  const verHistoricoCompleto = searchParams.get('historico') === '1'

  // Um usuário "unidade" só consulta os vales da própria unidade — a query
  // já vem restrita a isso (e as Regras de Segurança do Firestore barram
  // qualquer tentativa de ler fora dali, mesmo que o app tentasse). Só
  // renderiza depois do ProtectedRoute garantir que `role` existe.
  const { role, unidade } = useAuth()
  const caller = useMemo(() => ({ role: role!, unidade }), [role, unidade])
  const { data, total, loading, refetch } = useVales(filters, page, caller, { somenteAbertos: !verHistoricoCompleto })

  function handleFiltersChange(f: ValesFilter) {
    setSearchParams(filtersToParams(f, 0, null, verHistoricoCompleto), { replace: true })
  }

  // Filtro de Título vem do checklist no botãozinho da própria coluna (ver
  // TituloFilterButton) — um título agrupa vários vales/mapas num boleto só,
  // então marcar um ou mais mostra tudo que compõe aquele(s) boleto(s).
  function handleTituloFilterChange(titulos: string[]) {
    handleFiltersChange({ ...filters, titulos: titulos.length > 0 ? titulos : undefined })
  }

  function handlePageChange(p: number) {
    setSearchParams(filtersToParams(filters, p, selectedMapa, verHistoricoCompleto), { replace: true })
  }

  function handleSelectMapa(mapa: string) {
    setSearchParams(filtersToParams(filters, page, mapa, verHistoricoCompleto), { replace: true })
  }

  function handleCloseDetail() {
    setSearchParams(filtersToParams(filters, page, null, verHistoricoCompleto), { replace: true })
  }

  // Ao abrir o histórico completo, se ninguém já tinha escolhido um período,
  // preenche o mês corrente sozinho — bate com o jeito que o time realmente
  // usa isso (conferir o que compôs um título ao fechar o mês) e evita virar
  // uma busca sem limite nenhum de período. Continua ajustável pelos campos
  // De/Até normalmente (inclusive pra ver um mês anterior).
  function handleToggleHistorico() {
    const indoParaHistorico = !verHistoricoCompleto
    const semPeriodoEscolhido = !filters.dateFrom && !filters.dateTo
    const novosFiltros = indoParaHistorico && semPeriodoEscolhido
      ? { ...filters, dateFrom: primeiroDiaMesISO(), dateTo: hojeISO() }
      : filters
    setSearchParams(filtersToParams(novosFiltros, 0, selectedMapa, indoParaHistorico), { replace: true })
  }

  return (
    <div className="p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6">
        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
          <ValesFilters value={filters} onChange={handleFiltersChange} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 p-3 md:p-4 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {total} vale{total !== 1 ? 's' : ''} encontrado{total !== 1 ? 's' : ''}
            </span>
            {!verHistoricoCompleto && (
              <span className="hidden sm:inline text-xs text-gray-400 dark:text-gray-500">(só em aberto)</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500 dark:text-gray-400">
              <span className="hidden sm:inline">Mostrando {data.length} de {total}</span>
              <span className="inline sm:hidden">{data.length}/{total}</span>
            </span>
            <Button
              onClick={handleToggleHistorico}
              size="sm"
              variant="outline"
              className="h-8 gap-2 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700/50"
              title={verHistoricoCompleto ? 'Mostrar só Pendente/Em Análise' : 'Mostrar também os já tratados/absorvidos/abonados'}
            >
              {verHistoricoCompleto ? <ListFilter className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
              {verHistoricoCompleto ? 'Só em aberto' : 'Ver histórico completo'}
            </Button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className={`${selectedMapa ? 'w-full lg:w-1/2' : 'w-full'} transition-all duration-300`}>
            <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
              <ValesTable
                data={data}
                total={total}
                page={page}
                loading={loading}
                onPageChange={handlePageChange}
                selectedMapa={selectedMapa}
                onSelectMapa={handleSelectMapa}
                tituloFilter={filters.titulos ?? []}
                onTituloFilterChange={handleTituloFilterChange}
                caller={caller}
              />
            </div>
          </div>

          {selectedMapa && (
            <div className="w-full lg:w-1/2 lg:sticky lg:top-6 transition-all duration-300">
              <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden lg:max-h-[calc(100vh-200px)] lg:overflow-y-auto p-4">
                <TratativaPanel mapa={selectedMapa} onClose={handleCloseDetail} onUpdated={refetch} />
              </div>
            </div>
          )}
        </div>
      </div>
      <Toaster />
    </div>
  )
}
