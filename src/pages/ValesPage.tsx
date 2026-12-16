import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileDown, Trash2, ListChecks } from 'lucide-react'
import { useVales } from '@/hooks/useVales'
import { useAuth } from '@/context/AuthContext'
import { exportarValesParaGinfo } from '@/lib/ginfo-export'
import { apagarValesSelecionados, fetchUltimoFaturamento } from '@/lib/db'
import { chaveCaso, partesChaveCaso } from '@/lib/caso-key'
import { ValesSubNav } from '@/components/vales/ValesSubNav'
import { ValesFilters } from '@/components/vales/ValesFilters'
import { ValesTable } from '@/components/vales/ValesTable'
import { TratativaPanel } from '@/components/vales/TratativaPanel'
import { TratativaLoteDialog } from '@/components/vales/TratativaLoteDialog'
import { CicloAbertoCards } from '@/components/vales/CicloAbertoCards'
import { BoletosAbertosAlert } from '@/components/vales/BoletosAbertosAlert'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import { useToast } from '@/components/ui/use-toast'
import { primeiroDiaMesISO, addDiasISO } from '@/lib/utils'
import type { ValesFilter, ValeStatus, Assinatura } from '@/types'

function filtersFromParams(params: URLSearchParams): ValesFilter {
  const f: ValesFilter = {}
  if (params.get('vale'))      f.vale      = params.get('vale')!
  const statuses = params.getAll('status') as ValeStatus[]
  if (statuses.length > 0)     f.statuses  = statuses
  const assinaturas = params.getAll('assinatura') as Assinatura[]
  if (assinaturas.length > 0)  f.assinaturas = assinaturas
  if (params.get('mapa'))      f.mapa      = params.get('mapa')!
  if (params.get('placa'))     f.placa     = params.get('placa')!
  if (params.get('motorista')) f.motorista = params.get('motorista')!
  if (params.get('ajudante'))  f.ajudante  = params.get('ajudante')!
  if (params.get('unidade'))   f.unidade   = params.get('unidade')!
  if (params.get('dateFrom'))  f.dateFrom  = params.get('dateFrom')!
  if (params.get('dateTo'))    f.dateTo    = params.get('dateTo')!
  const titulos = params.getAll('titulo')
  if (titulos.length > 0)      f.titulos   = titulos
  const acaoTp = params.getAll('acaoTp')
  if (acaoTp.length > 0)       f.acaoTransportadora = acaoTp
  const acaoAmbev = params.getAll('acaoAmbev')
  if (acaoAmbev.length > 0)    f.acao1Nivel = acaoAmbev
  return f
}

function filtersToParams(filters: ValesFilter, page: number, selected: { mapa: string; unidade: string } | null): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.vale)      params.set('vale', filters.vale)
  filters.statuses?.forEach(s => params.append('status', s))
  filters.assinaturas?.forEach(a => params.append('assinatura', a))
  if (filters.mapa)      params.set('mapa', filters.mapa)
  if (filters.placa)     params.set('placa', filters.placa)
  if (filters.motorista) params.set('motorista', filters.motorista)
  if (filters.ajudante)  params.set('ajudante', filters.ajudante)
  if (filters.unidade)   params.set('unidade', filters.unidade)
  if (filters.dateFrom)  params.set('dateFrom', filters.dateFrom)
  if (filters.dateTo)    params.set('dateTo', filters.dateTo)
  filters.titulos?.forEach(t => params.append('titulo', t))
  filters.acaoTransportadora?.forEach(a => params.append('acaoTp', a))
  filters.acao1Nivel?.forEach(a => params.append('acaoAmbev', a))
  if (page > 0)          params.set('page', String(page))
  if (selected)          { params.set('selected', selected.mapa); params.set('selectedUnidade', selected.unidade) }
  return params
}

export function ValesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()

  const filters = useMemo(() => filtersFromParams(searchParams), [
    searchParams.get('vale'),
    searchParams.getAll('status').join(','),
    searchParams.getAll('assinatura').join(','),
    searchParams.get('mapa'),
    searchParams.get('placa'),
    searchParams.get('motorista'),
    searchParams.get('ajudante'),
    searchParams.get('unidade'),
    searchParams.get('dateFrom'),
    searchParams.get('dateTo'),
    searchParams.getAll('titulo').join(','),
    searchParams.getAll('acaoTp').join(','),
    searchParams.getAll('acaoAmbev').join(','),
  ])
  const page = parseInt(searchParams.get('page') ?? '0', 10)
  // Caso aberto na tratativa = (mapa, unidade) — "mapa" sozinho pode
  // coincidir entre unidades diferentes (ver lib/caso-key.ts).
  const selectedMapa = searchParams.get('selected')
  const selectedUnidade = searchParams.get('selectedUnidade')

  // Um usuário "unidade" só consulta os vales das unidades liberadas pra
  // ele — a query já vem restrita a isso no backend (ver
  // server/src/lib/autorizacao.ts), não só na tela. Só renderiza depois do
  // ProtectedRoute garantir que `role` existe.
  const { role, unidades } = useAuth()
  const caller = useMemo(() => ({ role: role!, unidades }), [role, unidades])
  const { data, total, loading, refetch } = useVales(filters, page, caller)

  // Pra quem tem só 1 unidade liberada, sempre ela. Admin, ou quem tem 2+
  // liberadas, só vê o resumo do ciclo aberto quando escolhe uma unidade
  // específica no filtro (ver CicloAbertoCards.tsx — não dá pra somar ciclo
  // de faturamento de unidades diferentes).
  const cicloUnidade = (role === 'admin' || unidades.length > 1) ? (filters.unidade ?? null) : (unidades[0] ?? null)

  // Seleção pra exportação em massa pro Ginfo (ver lib/ginfo-export.ts) —
  // por MAPA. Persiste entre páginas de propósito (dá pra ir selecionando
  // em várias páginas antes de exportar tudo de uma vez).
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [exportando, setExportando] = useState(false)
  const [apagando, setApagando] = useState(false)
  const [loteDialogAberto, setLoteDialogAberto] = useState(false)

  function handleToggleSelect(mapa: string, unidade: string) {
    const chave = chaveCaso(mapa, unidade)
    setSelected(prev => {
      const next = new Set(prev)
      next.has(chave) ? next.delete(chave) : next.add(chave)
      return next
    })
  }

  function handleToggleSelectAll() {
    const todosVisiveisSelecionados = data.length > 0 && data.every(r => selected.has(chaveCaso(r.mapa, r.unidade)))
    setSelected(prev => {
      const next = new Set(prev)
      data.forEach(r => {
        const chave = chaveCaso(r.mapa, r.unidade)
        todosVisiveisSelecionados ? next.delete(chave) : next.add(chave)
      })
      return next
    })
  }

  async function handleExportarGinfo() {
    setExportando(true)
    try {
      const resultado = await exportarValesParaGinfo([...selected].map(partesChaveCaso))
      setSelected(new Set())
      await refetch()
      const motivos: string[] = []
      if (resultado.mapasIgnoradosAbonado.length > 0) motivos.push(`${resultado.mapasIgnoradosAbonado.length} Abonado Ambev (nada a cobrar)`)
      if (resultado.mapasIgnoradosFreteiro.length > 0) motivos.push(`${resultado.mapasIgnoradosFreteiro.length} de freteiro (lança manual no Ginfo — marque na tratativa)`)

      if (resultado.mapasExportados.length === 0) {
        toast({
          title: 'Nada pra exportar',
          description: `Nenhum dos mapas selecionados entra no arquivo: ${motivos.join(', ')}.`,
          variant: 'destructive',
        })
        return
      }
      toast({
        title: 'Exportado pro Ginfo',
        description: `${resultado.mapasExportados.length} mapa${resultado.mapasExportados.length !== 1 ? 's' : ''} no arquivo, já marcado${resultado.mapasExportados.length !== 1 ? 's' : ''} como lançado.`
          + (motivos.length > 0 ? ` Ficaram de fora: ${motivos.join(', ')}.` : ''),
      })
    } finally {
      setExportando(false)
    }
  }

  // Admin only (ver botão abaixo) — apaga de vez os mapas marcados, com
  // tratativa/abono futuro/ND junto (ver DELETE /api/vales). Diferente de
  // "Exportar selecionados": aqui o dado some, não só marca como lançado.
  async function handleApagarSelecionados() {
    if (!confirm(`Apagar PERMANENTEMENTE os ${selected.size} vale(s) selecionado(s)? Tratativa, abono futuro e ND ligados a eles também somem. Sem volta.`)) return
    setApagando(true)
    try {
      const r = await apagarValesSelecionados([...selected].map(partesChaveCaso))
      setSelected(new Set())
      await refetch()
      toast({
        title: 'Vales apagados',
        description: `${r.vales} vale(s), ${r.tratativas} tratativa(s), ${r.abonosFuturos} abono(s) futuro(s) e ${r.notasDebito} ND apagados.`,
      })
    } finally {
      setApagando(false)
    }
  }

  function handleFiltersChange(f: ValesFilter) {
    setSearchParams(filtersToParams(f, 0, null), { replace: true })
  }

  // Filtro de Título vem do checklist no botãozinho da própria coluna (ver
  // TituloFilterButton) — um título agrupa vários vales/mapas num boleto só,
  // então marcar um ou mais mostra tudo que compõe aquele(s) boleto(s).
  function handleTituloFilterChange(titulos: string[]) {
    handleFiltersChange({ ...filters, titulos: titulos.length > 0 ? titulos : undefined })
  }

  // Filtro de funil das colunas Ação TP/Ação Ambev (ver AcaoFilterButton) —
  // mesma ideia do título, mas domínio fechado (ver ACAO_OPTIONS).
  function handleAcaoTpFilterChange(valores: string[]) {
    handleFiltersChange({ ...filters, acaoTransportadora: valores.length > 0 ? valores : undefined })
  }

  function handleAcaoAmbevFilterChange(valores: string[]) {
    handleFiltersChange({ ...filters, acao1Nivel: valores.length > 0 ? valores : undefined })
  }

  function handlePageChange(p: number) {
    setSearchParams(filtersToParams(filters, p, selectedMapa && selectedUnidade ? { mapa: selectedMapa, unidade: selectedUnidade } : null), { replace: true })
  }

  function handleSelectMapa(mapa: string, unidade: string) {
    setSearchParams(filtersToParams(filters, page, { mapa, unidade }), { replace: true })
  }

  function handleCloseDetail() {
    setSearchParams(filtersToParams(filters, page, null), { replace: true })
  }

  // A tela sempre mantém um período preenchido sozinha, sem precisar de
  // botão "ver histórico" — basta usar os campos De/Até pra procurar pra
  // trás manualmente quando precisar. Enquanto ninguém escolheu um período à
  // mão (De/Até vazios), preenche o De sozinho: normalmente o mês corrente,
  // mas se o ciclo aberto atual (ver CicloAbertoCards.tsx) começou ANTES do
  // mês corrente — ainda não faturou desde então — estende pra trás até o
  // início do ciclo, senão ficaria faltando vale de um boleto que ainda nem
  // fechou. Assim que faturar de novo, o ciclo começa depois do mês atual, e
  // isso volta a mostrar só o mês corrente sozinho.
  // De propósito NÃO preenche o Até (fica em aberto, "até agora") — travar
  // num hojeISO() fixo aqui fazia o filtro "grudar" na data em que foi
  // calculado, escondendo qualquer vale tratado/importado em dias seguintes.
  // `autoDateFromRef` guarda o que FOI preenchido por este efeito (não pelo
  // usuário) — sem isso, o 1º cálculo acontece antes do admin escolher uma
  // unidade (cicloUnidade ainda null, preenche só o mês corrente) e nunca
  // mais refaz a conta quando a unidade é escolhida depois, já que o campo
  // deixa de estar "vazio". Com a ref, o efeito sabe que aquele valor ainda
  // é "provisório" e tem permissão de recalcular assim que cicloUnidade
  // aparecer — mas nunca sobrescreve uma data digitada à mão.
  const autoDateFromRef = useRef<string | null>(null)
  useEffect(() => {
    const semPeriodoEscolhido = !filters.dateFrom && !filters.dateTo
    const dateFromEhAutoFill = !filters.dateTo && filters.dateFrom != null && filters.dateFrom === autoDateFromRef.current
    if (!semPeriodoEscolhido && !dateFromEhAutoFill) return

    let cancelado = false
    ;(async () => {
      let dateFrom = primeiroDiaMesISO()
      if (cicloUnidade) {
        const ultimo = await fetchUltimoFaturamento(cicloUnidade)
        const inicioCiclo = ultimo.data ? addDiasISO(ultimo.data, 1) : null
        if (inicioCiclo && inicioCiclo < dateFrom) dateFrom = inicioCiclo
      }
      if (cancelado || dateFrom === filters.dateFrom) return
      autoDateFromRef.current = dateFrom
      setSearchParams(filtersToParams({ ...filters, dateFrom }, page, selectedMapa && selectedUnidade ? { mapa: selectedMapa, unidade: selectedUnidade } : null), { replace: true })
    })()
    return () => { cancelado = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.dateFrom, filters.dateTo, cicloUnidade])

  return (
    <div className="p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <ValesSubNav />
          <BoletosAbertosAlert unidade={cicloUnidade} />
        </div>

        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
          <ValesFilters value={filters} onChange={handleFiltersChange} />
        </div>

        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 p-3 md:p-4 shadow-xl shadow-gray-200/20 dark:shadow-black/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {total} vale{total !== 1 ? 's' : ''} encontrado{total !== 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-500 dark:text-gray-400">
                <span className="hidden sm:inline">Mostrando {data.length} de {total}</span>
                <span className="inline sm:hidden">{data.length}/{total}</span>
              </span>
              {selected.size > 0 && (
                <Button
                  onClick={handleExportarGinfo}
                  disabled={exportando}
                  size="sm"
                  className="h-8 gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white shadow-lg shadow-blue-500/30"
                  title="Gera o .xlsx de importação em massa do Ginfo pros mapas marcados e já sinaliza como lançado"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  {exportando ? 'Exportando...' : `Exportar selecionados (${selected.size})`}
                </Button>
              )}
              {selected.size > 0 && (
                <Button
                  onClick={() => setLoteDialogAberto(true)}
                  size="sm"
                  variant="outline"
                  className="h-8 gap-2"
                  title="Muda status e/ou assinatura de todos os mapas marcados de uma vez"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Tratativa em massa ({selected.size})
                </Button>
              )}
              {selected.size > 0 && role === 'admin' && (
                <Button
                  onClick={handleApagarSelecionados}
                  disabled={apagando}
                  size="sm"
                  variant="destructive"
                  className="h-8 gap-2"
                  title="Apaga de vez os vales marcados (e tratativa/abono futuro/ND junto)"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {apagando ? 'Apagando...' : `Apagar selecionados (${selected.size})`}
                </Button>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-gray-200/30 dark:border-gray-700/30">
            <CicloAbertoCards unidade={cicloUnidade} />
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
                selectedUnidade={selectedUnidade}
                onSelectMapa={handleSelectMapa}
                tituloFilter={filters.titulos ?? []}
                onTituloFilterChange={handleTituloFilterChange}
                acaoTpFilter={filters.acaoTransportadora ?? []}
                onAcaoTpFilterChange={handleAcaoTpFilterChange}
                acaoAmbevFilter={filters.acao1Nivel ?? []}
                onAcaoAmbevFilterChange={handleAcaoAmbevFilterChange}
                caller={caller}
                unidadeEmFoco={cicloUnidade}
                selected={selected}
                onToggleSelect={handleToggleSelect}
                onToggleSelectAll={handleToggleSelectAll}
              />
            </div>
          </div>

          {selectedMapa && selectedUnidade && (
            <div className="w-full lg:w-1/2 lg:sticky lg:top-6 transition-all duration-300">
              <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto p-4">
                <TratativaPanel mapa={selectedMapa} unidade={selectedUnidade} onClose={handleCloseDetail} onUpdated={refetch} />
              </div>
            </div>
          )}
        </div>
      </div>

      <TratativaLoteDialog
        open={loteDialogAberto}
        onOpenChange={setLoteDialogAberto}
        casos={[...selected].map(partesChaveCaso)}
        onAplicado={() => { setSelected(new Set()); refetch() }}
      />

      <Toaster />
    </div>
  )
}
