import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fetchValesDesde } from '@/lib/db'
import { fetchMapasResumo } from '@/hooks/useVales'
import { prazoAberto, prazoInfo } from '@/lib/prazo'
import { abonoAgregado, statusEfetivo } from '@/lib/vale-abono'
import { useAuth } from '@/context/AuthContext'
import { useUnidadeFiltro } from '@/hooks/useUnidadeFiltro'
import { RankingTable, type RankingLinha } from '@/components/dashboard/RankingTable'
import { EvolucaoChart, type ModoEvolucao, type PontoEvolucao } from '@/components/dashboard/EvolucaoChart'
import { StatusMultiSelect } from '@/components/vales/StatusMultiSelect'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/useTheme'
import { cn, primeiroDiaMesISO, hojeISO, diaDaSemanaISO, diffDiasISO, addDiasISO } from '@/lib/utils'
import type { Vale, MapaResumo, ValeStatus } from '@/types'

// Uma linha por MAPA (não por item — ver useVales.ts), já com o status
// EFETIVO (abono 100% manda mais que o status manual, mesmo critério de
// toda a tela de Gestão de Vales) pra poder filtrar por status aqui também.
interface MapaLinha {
  mapa: string
  data: string | null
  valorTotal: number
  motorista: string
  ajudante1: string | null
  ajudante2: string | null
  statusEf: ValeStatus
}

function agruparPorMapa(vales: Vale[], unidade: string | null): MapaLinha[] {
  const porMapa = new Map<string, Vale[]>()
  for (const v of vales) {
    if (unidade && v.unidade !== unidade) continue
    const grupo = porMapa.get(v.mapa) ?? []
    grupo.push(v)
    porMapa.set(v.mapa, grupo)
  }
  const resultado: MapaLinha[] = []
  for (const linhas of porMapa.values()) {
    const principal = linhas[0]
    resultado.push({
      mapa: principal.mapa,
      data: principal.data,
      valorTotal: linhas.reduce((s, l) => s + l.valor, 0),
      motorista: principal.motorista,
      ajudante1: principal.ajudante1,
      ajudante2: principal.ajudante2,
      statusEf: statusEfetivo(abonoAgregado(linhas), principal.status),
    })
  }
  return resultado
}

function filtrarPorDataEStatus(mapas: MapaLinha[], dateFrom: string, dateTo: string, statuses: ValeStatus[]): MapaLinha[] {
  return mapas.filter(m => {
    if (dateFrom && (!m.data || m.data < dateFrom)) return false
    if (dateTo && (!m.data || m.data > dateTo)) return false
    if (statuses.length > 0 && !statuses.includes(m.statusEf)) return false
    return true
  })
}

// Mapa com 2 ajudantes conta pra cada um dos dois — os dois participaram do
// vale, não só "meio vale" cada. O filtro cruzado (clicar um ajudante pra
// ver só os motoristas que saíram com ele, ou vice-versa) só afeta a tabela
// AO LADO — a que foi clicada continua mostrando o ranking geral, pra dar
// pra "pivotar" a partir de qualquer um dos dois lados.
function computarRankings(mapas: MapaLinha[], filtroAjudante: string | null, filtroMotorista: string | null): { ajudantes: RankingLinha[]; motoristas: RankingLinha[] } {
  const paraAjudantes = filtroMotorista ? mapas.filter(m => m.motorista === filtroMotorista) : mapas
  const paraMotoristas = filtroAjudante ? mapas.filter(m => m.ajudante1 === filtroAjudante || m.ajudante2 === filtroAjudante) : mapas

  const ajudantes = new Map<string, RankingLinha>()
  for (const m of paraAjudantes) {
    for (const nome of [m.ajudante1, m.ajudante2]) {
      if (!nome) continue
      const atual = ajudantes.get(nome) ?? { nome, qtd: 0, valor: 0 }
      atual.qtd++; atual.valor += m.valorTotal
      ajudantes.set(nome, atual)
    }
  }
  const motoristas = new Map<string, RankingLinha>()
  for (const m of paraMotoristas) {
    const atual = motoristas.get(m.motorista) ?? { nome: m.motorista, qtd: 0, valor: 0 }
    atual.qtd++; atual.valor += m.valorTotal
    motoristas.set(m.motorista, atual)
  }

  return { ajudantes: [...ajudantes.values()], motoristas: [...motoristas.values()] }
}

const NOMES_DIA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// "Ano" e "Mês" geram 1 ponto por mês/dia dentro do período filtrado (De/Até
// é o mesmo filtro das tabelas — ver comentário no JSX); pra comparar os
// dias de UM mês só, basta estreitar o período pra esse mês (atalho "Mês
// atual" faz isso). "Semana" soma por dia da SEMANA (não por semana do
// calendário) — mostra se quinta/sexta/sábado geram mais vale, por exemplo.
function gerarPontosEvolucao(mapas: MapaLinha[], dateFrom: string, dateTo: string, modo: ModoEvolucao): { pontos: PontoEvolucao[]; aviso?: string } {
  if (modo === 'semana') {
    const pontos = NOMES_DIA_SEMANA.map((label, i) => ({ chave: String(i), label, qtd: 0, valor: 0 }))
    for (const m of mapas) {
      if (!m.data) continue
      const i = diaDaSemanaISO(m.data)
      pontos[i].qtd++
      pontos[i].valor += m.valorTotal
    }
    return { pontos }
  }

  if (!dateFrom || !dateTo) return { pontos: [], aviso: 'Defina um período (De/Até) pra ver a evolução.' }

  if (modo === 'ano') {
    const [anoDe, mesDe] = dateFrom.split('-').map(Number)
    const [anoAte, mesAte] = dateTo.split('-').map(Number)
    const totalMeses = (anoAte - anoDe) * 12 + (mesAte - mesDe) + 1
    if (totalMeses > 36 || totalMeses < 1) return { pontos: [], aviso: 'Período muito longo pra ver por mês — estreite o filtro de data.' }

    const porChave = new Map<string, PontoEvolucao>()
    for (let i = 0; i < totalMeses; i++) {
      const totalMes = mesDe - 1 + i
      const ano = anoDe + Math.floor(totalMes / 12)
      const mes = (totalMes % 12) + 1
      const chave = `${ano}-${String(mes).padStart(2, '0')}`
      porChave.set(chave, { chave, label: `${NOMES_MES[mes - 1]}/${String(ano).slice(2)}`, qtd: 0, valor: 0 })
    }
    for (const m of mapas) {
      if (!m.data) continue
      const p = porChave.get(m.data.slice(0, 7))
      if (p) { p.qtd++; p.valor += m.valorTotal }
    }
    return { pontos: [...porChave.values()] }
  }

  // modo === 'mes': 1 ponto por dia corrido do período
  const totalDias = diffDiasISO(dateFrom, dateTo) + 1
  if (totalDias > 120 || totalDias < 1) return { pontos: [], aviso: 'Período muito longo pra ver por dia — estreite o filtro (ex.: só um mês) ou use a visão Ano/Semana.' }
  const porChave = new Map<string, PontoEvolucao>()
  for (let i = 0; i < totalDias; i++) {
    const chave = addDiasISO(dateFrom, i)
    const [, mm, dd] = chave.split('-')
    porChave.set(chave, { chave, label: `${dd}/${mm}`, qtd: 0, valor: 0 })
  }
  for (const m of mapas) {
    if (!m.data) continue
    const p = porChave.get(m.data)
    if (p) { p.qtd++; p.valor += m.valorTotal }
  }
  return { pontos: [...porChave.values()] }
}

interface PrazoResumo { vencidos: number; hoje: number; amanha: number }

// Mesma regra de "ainda é uma corrida contra o tempo" do PrazoBadge.tsx (ver
// lib/prazo.ts) — só conta mapa que ainda está realmente aberto (status
// pendente/em_analise e TP sem ação), senão todo mapa já resolvido no
// passado ficaria contando como "vencido" pra sempre. Não respeita o
// filtro de data/status do resto da página de propósito: prazo é sobre
// AGORA, não sobre um recorte histórico.
function computarPrazoResumo(mapas: MapaResumo[]): PrazoResumo {
  const resumo: PrazoResumo = { vencidos: 0, hoje: 0, amanha: 0 }
  for (const m of mapas) {
    if (!prazoAberto(m.status, m.acaoTransportadora)) continue
    const info = prazoInfo(m.dataLimite)
    if (!info) continue
    if (info.label === 'Vencido') resumo.vencidos++
    else if (info.label === 'Hoje') resumo.hoje++
    else if (info.label === 'Amanhã') resumo.amanha++
  }
  return resumo
}

interface PrazoTileProps {
  label: string
  valor: number
  tom: 'red' | 'yellow'
}

function PrazoTile({ label, valor, tom }: PrazoTileProps) {
  return (
    <Link
      to="/vales/gestao"
      className={cn(
        'rounded-xl border px-4 py-3 transition-colors hover:brightness-95',
        tom === 'red'
          ? 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900'
          : 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-400 dark:border-yellow-900',
      )}
    >
      <div className="text-xs font-medium opacity-80 flex items-center gap-1">
        {tom === 'red' && <AlertTriangle className="h-3 w-3" />}
        {label}
      </div>
      <div className="text-xl font-bold mt-0.5">{valor}</div>
    </Link>
  )
}

export function DashboardPage() {
  const { role, unidades } = useAuth()
  const { dark } = useTheme()
  const { unidadeEfetiva, unidadeFiltro, setUnidadeFiltro, opcoes, mostrarSeletor } = useUnidadeFiltro()
  const [vales, setVales] = useState<Vale[]>([])
  const [mapasPrazo, setMapasPrazo] = useState<MapaResumo[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingPrazo, setLoadingPrazo] = useState(true)

  // Filtro de período + status — escopa o gráfico E as duas tabelas de
  // ranking (ver pedido: "respeitam filtro de data e status"). O seletor de
  // Ano é o controle principal (De/Até sempre virando 01/01 a 31/12 do ano
  // escolhido) — evita alguém deixar um período gigante sem querer e travar
  // no aviso de "período muito longo". De/Até continuam editáveis por baixo,
  // pra quem quiser estreitar mais (ex.: comparar os dias de um mês só, ou
  // olhar algo que atravessa a virada do ano).
  const anoAtual = new Date().getFullYear()
  const [ano, setAno] = useState(anoAtual)
  const [dateFrom, setDateFrom] = useState(`${anoAtual}-01-01`)
  const [dateTo, setDateTo] = useState(`${anoAtual}-12-31`)
  const [statuses, setStatuses] = useState<ValeStatus[]>([])
  const [modo, setModo] = useState<ModoEvolucao>('ano')

  function selecionarAno(novoAno: number) {
    setAno(novoAno)
    setDateFrom(`${novoAno}-01-01`)
    setDateTo(`${novoAno}-12-31`)
  }

  // Filtro cruzado entre as duas tabelas (ver computarRankings acima) — só
  // um dos dois ativo por vez (selecionar um lado limpa o outro).
  const [filtroAjudante, setFiltroAjudante] = useState<string | null>(null)
  const [filtroMotorista, setFiltroMotorista] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    fetchValesDesde().then(v => { setVales(v); setLoading(false) })
  }, [])

  // fetchMapasResumo já calcula dataLimite/status/ação TP (ver useVales.ts) —
  // reusa a mesma conta do PrazoBadge em vez de duplicar no front.
  useEffect(() => {
    setLoadingPrazo(true)
    fetchMapasResumo({ unidade: unidadeEfetiva ?? undefined }, { role: role ?? 'unidade', unidades })
      .then(m => { setMapasPrazo(m); setLoadingPrazo(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unidadeEfetiva, role])

  const mapas = agruparPorMapa(vales, unidadeEfetiva)

  // Anos com pelo menos 1 vale (mais o ano corrente, mesmo sem nada ainda,
  // pra o seletor nunca aparecer vazio na primeira vez que alguém usa).
  const anosDisponiveis = [...new Set(mapas.map(m => m.data?.slice(0, 4)).filter((a): a is string => !!a).map(Number))]
    .sort((a, b) => b - a)
  if (!anosDisponiveis.includes(anoAtual)) anosDisponiveis.unshift(anoAtual)

  const mapasFiltrados = filtrarPorDataEStatus(mapas, dateFrom, dateTo, statuses)
  const { ajudantes, motoristas } = computarRankings(mapasFiltrados, filtroAjudante, filtroMotorista)

  // Clicar um nome numa das tabelas também recorta o gráfico pros vales
  // daquela pessoa (pedido: "o gráfico mostrar os vales daquele colaborador
  // clicado") — só um filtro ativo por vez (ver selecionarAjudante/
  // selecionarMotorista), então nunca os dois ao mesmo tempo aqui.
  const colaboradorEmFoco = filtroAjudante ?? filtroMotorista
  const mapasParaGrafico = filtroAjudante
    ? mapasFiltrados.filter(m => m.ajudante1 === filtroAjudante || m.ajudante2 === filtroAjudante)
    : filtroMotorista
      ? mapasFiltrados.filter(m => m.motorista === filtroMotorista)
      : mapasFiltrados
  const { pontos, aviso: avisoPeriodoLongo } = gerarPontosEvolucao(mapasParaGrafico, dateFrom, dateTo, modo)
  const prazoResumo = computarPrazoResumo(mapasPrazo)

  function selecionarAjudante(nome: string | null) {
    setFiltroAjudante(nome)
    setFiltroMotorista(null)
  }
  function selecionarMotorista(nome: string | null) {
    setFiltroMotorista(nome)
    setFiltroAjudante(null)
  }
  function usarMesAtual() {
    setDateFrom(primeiroDiaMesISO())
    setDateTo(hojeISO())
  }

  return (
    <div className="p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6">
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-gray-100">Dashboard</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
            Farol de quem mais gera vale — por ajudante e por motorista. Clique num nome pra ver só quem saiu junto com ele.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 p-3 md:p-4 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
          {mostrarSeletor && (
            <div className="flex flex-col gap-1">
              <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Unidade</label>
              <Select
                value={unidadeFiltro ?? '__todas__'}
                onValueChange={v => setUnidadeFiltro(v === '__todas__' ? null : v)}
              >
                <SelectTrigger className="h-9 w-48"><SelectValue placeholder="Todas" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__todas__">Todas</SelectItem>
                  {opcoes.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Ano</label>
            <Select value={String(ano)} onValueChange={v => selecionarAno(Number(v))}>
              <SelectTrigger className="h-9 w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                {anosDisponiveis.map(a => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">De</label>
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-9 w-36" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Até</label>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-9 w-36" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Status</label>
            <StatusMultiSelect value={statuses} onChange={setStatuses} />
          </div>
          {modo === 'mes' && (
            <Button type="button" size="sm" variant="outline" className="h-9" onClick={usarMesAtual}>
              Mês atual
            </Button>
          )}
        </div>

        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200">Evolução no período</h2>
              {colaboradorEmFoco && (
                <button
                  type="button"
                  onClick={() => { setFiltroAjudante(null); setFiltroMotorista(null) }}
                  className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400 px-2 py-0.5 text-xs font-medium hover:bg-blue-200 dark:hover:bg-blue-950/60"
                >
                  Só vales de {colaboradorEmFoco} — limpar
                </button>
              )}
            </div>
            <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
              {([['ano', 'Ano'], ['mes', 'Mês'], ['semana', 'Semana']] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModo(m)}
                  className={cn(
                    'px-3 py-1.5 text-sm font-medium transition-colors',
                    modo === m
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                      : 'bg-transparent text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700/50',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {modo === 'semana' && (
            <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">Soma de todo o período filtrado, por dia da semana — mostra se algum dia costuma gerar mais vale.</p>
          )}
          {modo === 'mes' && (
            <p className="text-xs text-gray-400 dark:text-gray-500 mb-3">Dica: estreite o período (De/Até) pra comparar os dias de um mês só — o botão "Mês atual" faz isso.</p>
          )}
          <EvolucaoChart pontos={pontos} dark={dark} avisoPeriodoLongo={avisoPeriodoLongo} />
        </div>

        <div>
          <h2 className="font-semibold text-sm text-gray-700 dark:text-gray-200 mb-2">Prazo do Promax</h2>
          {loadingPrazo ? (
            <p className="text-xs text-gray-400 dark:text-gray-500">Carregando...</p>
          ) : prazoResumo.vencidos === 0 && prazoResumo.hoje === 0 && prazoResumo.amanha === 0 ? (
            <p className="text-xs text-gray-400 dark:text-gray-500">Nenhum mapa vencendo nos próximos dias.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl">
              <PrazoTile label="Vencidos" valor={prazoResumo.vencidos} tom="red" />
              <PrazoTile label="Vence hoje" valor={prazoResumo.hoje} tom="red" />
              <PrazoTile label="Vence amanhã" valor={prazoResumo.amanha} tom="yellow" />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <RankingTable
            titulo="Ajudantes"
            colunaNome="Ajudante"
            outroColunaNome="motoristas"
            data={ajudantes}
            loading={loading}
            selecionado={filtroAjudante}
            onSelecionar={selecionarAjudante}
            filtradoPor={filtroMotorista}
          />
          <RankingTable
            titulo="Motoristas"
            colunaNome="Motorista"
            outroColunaNome="ajudantes"
            data={motoristas}
            loading={loading}
            selecionado={filtroMotorista}
            onSelecionar={selecionarMotorista}
            filtradoPor={filtroAjudante}
          />
        </div>
      </div>
    </div>
  )
}
