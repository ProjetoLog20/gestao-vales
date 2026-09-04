import { useCallback, useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { fetchPrazos } from '@/lib/db'
import { PAGE_SIZE } from '@/lib/constants'
import { linhaAbonada, abonoAgregado, resumirAcoes } from '@/lib/vale-abono'
import { addDiasISO } from '@/lib/utils'
import type { Vale, ValesFilter, MapaResumo, Role, ValeStatus } from '@/types'

const valesCol = collection(db, 'vales')

// Status considerados "em aberto" — ver opts.somenteAbertos em
// fetchMapasResumo abaixo.
const STATUS_ABERTOS: ValeStatus[] = ['pendente', 'em_analise']

function chunk<T>(arr: T[], tamanho: number): T[][] {
  const partes: T[][] = []
  for (let i = 0; i < arr.length; i += tamanho) partes.push(arr.slice(i, i + tamanho))
  return partes
}

// Filtra pelo MAPA inteiro (grupo de linhas), não linha a linha — importante
// pros campos que podem variar entre os itens de um mesmo mapa (status
// "Abonado Ambev", Item Tipo, Ação Transportadora, Ação 1º Nível): o mapa
// entra no resultado se QUALQUER linha dele bater no filtro. Isso evita que
// o valor total (ver toMapaResumo) fique errado por causa de linhas que
// ficariam de fora se o filtro fosse aplicado linha a linha.
function matchesMapa(linhas: Vale[], f: ValesFilter): boolean {
  const principal = linhas[0]
  if (f.vale && !principal.vale.toLowerCase().includes(f.vale.toLowerCase())) return false
  if (f.mapa && !principal.mapa.toLowerCase().includes(f.mapa.toLowerCase())) return false
  if (f.placa && !principal.placa.toLowerCase().includes(f.placa.toLowerCase())) return false
  if (f.motorista && !principal.motorista.toLowerCase().includes(f.motorista.toLowerCase())) return false
  if (f.dateFrom && (!principal.data || principal.data < f.dateFrom)) return false
  if (f.dateTo && (!principal.data || principal.data > f.dateTo)) return false
  if (f.titulos && f.titulos.length > 0 && !f.titulos.includes(principal.titulo ?? '')) return false

  // "Abonado Ambev" é calculado por linha (ver lib/vale-abono.ts), não é um
  // valor que fique gravado em l.status — por isso o filtro trata ele à parte.
  if (f.status === 'abonado_ambev' && !linhas.some(linhaAbonada)) return false
  if (f.status && f.status !== 'abonado_ambev' && !linhas.some(l => l.status === f.status)) return false
  if (f.itemTipo && !linhas.some(l => l.itemTipo === f.itemTipo)) return false
  if (f.acaoTransportadora && !linhas.some(l => l.acaoTransportadora === f.acaoTransportadora)) return false
  if (f.acao1Nivel && !linhas.some(l => l.acao1Nivel === f.acao1Nivel)) return false

  return true
}

// Resume as linhas de um mapa numa linha só — valor somado e abono agregado
// (ver MapaResumo em types/index.ts). Os outros campos (vale, data, placa,
// motorista, ajudantes, título) são constantes dentro de um mesmo mapa numa
// mesma importação, então basta pegar da primeira linha.
// `prazosPorUnidade` vem do cadastro de Prazos (tela dentro de Importação)
// — sem prazo cadastrado pra unidade do mapa, ou sem Emissão Vale (planilha
// antiga), dataLimite fica null e o marcador mostra "—" (ver lib/prazo.ts).
function toMapaResumo(linhas: Vale[], prazosPorUnidade: Map<string, number>): MapaResumo {
  const principal = linhas[0]
  const prazoDias = prazosPorUnidade.get(principal.unidade)
  const dataLimite = principal.emissaoVale && prazoDias != null
    ? addDiasISO(principal.emissaoVale, prazoDias)
    : null

  return {
    mapa: principal.mapa,
    vale: principal.vale,
    status: principal.status,
    data: principal.data,
    ajudante1: principal.ajudante1,
    ajudante2: principal.ajudante2,
    valorTotal: linhas.reduce((soma, l) => soma + l.valor, 0),
    abono: abonoAgregado(linhas),
    acaoTransportadora: resumirAcoes(linhas.map(l => l.acaoTransportadora)),
    acaoAmbev: resumirAcoes(linhas.map(l => l.acao1Nivel)),
    titulo: principal.titulo,
    dataLimite,
  }
}

// Quem chama precisa dizer role/unidade — um usuário "unidade" só pode
// consultar os vales da própria unidade (a query já vem restrita a isso, e
// as Regras de Segurança do Firestore barram qualquer tentativa de ler fora
// dali mesmo que o app tentasse — ver firestore.rules). Admin vê tudo.
//
// A busca em si tenta ser o mais restrita possível DIRETO na consulta ao
// Firestore (não só filtrar na tela depois de baixar tudo — leitura tem
// custo no plano gratuito, ver README), em ordem de prioridade:
//
//  1. Título selecionado no filtro → busca só por esses títulos. É uma
//     busca específica (alguém procurando o que compõe um boleto — ver
//     TituloFilterButton.tsx), então ignora tanto "só em aberto" quanto
//     período: um título de boleto já fechado quase sempre está fora do
//     "em aberto" mesmo, e é exatamente por isso que precisa aparecer.
//  2. Período (De/Até do filtro) → restringe por data direto na consulta.
//     É o que a tela preenche sozinha ao abrir "Ver histórico completo"
//     (mês corrente, por padrão — ver ValesPage.tsx) — bate com o jeito
//     que o time realmente usa isso (fechamento de mês).
//  3. `opts.somenteAbertos` (e ninguém escolheu status nem período) →
//     restringe a Pendente/Em Análise. É o modo padrão da tela.
//  4. Nenhuma das anteriores → busca tudo (só a unidade, pro não-admin).
//
// Em todo caso o matchesMapa abaixo roda por cima do resultado e garante a
// resposta certa de qualquer jeito — essas restrições na consulta são só
// uma otimização de custo, nunca a única linha de defesa.
export async function fetchMapasResumo(
  filters: ValesFilter,
  caller: { role: Role; unidade: string | null },
  opts: { somenteAbertos: boolean } = { somenteAbertos: false },
): Promise<MapaResumo[]> {
  const restricaoUnidade = caller.role !== 'admin' ? [where('unidade', '==', caller.unidade ?? '')] : []

  async function buscarDocs() {
    if (filters.titulos && filters.titulos.length > 0) {
      // "in" do Firestore aceita só até 30 valores por vez.
      const snaps = await Promise.all(
        chunk(filters.titulos!, 30).map(grupo => getDocs(query(valesCol, ...restricaoUnidade, where('titulo', 'in', grupo)))),
      )
      return snaps.flatMap(s => s.docs)
    }

    const restricoes = [...restricaoUnidade]
    if (filters.dateFrom) restricoes.push(where('data', '>=', filters.dateFrom))
    if (filters.dateTo) restricoes.push(where('data', '<=', filters.dateTo))
    if (!filters.dateFrom && !filters.dateTo && opts.somenteAbertos && !filters.status) {
      restricoes.push(where('status', 'in', STATUS_ABERTOS))
    }
    const valesQuery = restricoes.length > 0 ? query(valesCol, ...restricoes) : valesCol
    return (await getDocs(valesQuery)).docs
  }

  const [docs, prazos] = await Promise.all([buscarDocs(), fetchPrazos()])
  const todas = docs.map(d => ({ id: d.id, ...d.data() }) as Vale)
  const prazosPorUnidade = new Map(prazos.map(p => [p.unidade, p.prazoDias]))

  const porMapa = new Map<string, Vale[]>()
  for (const v of todas) {
    const grupo = porMapa.get(v.mapa) ?? []
    grupo.push(v)
    porMapa.set(v.mapa, grupo)
  }

  const resumos: MapaResumo[] = []
  for (const linhas of porMapa.values()) {
    if (matchesMapa(linhas, filters)) resumos.push(toMapaResumo(linhas, prazosPorUnidade))
  }
  return resumos.sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''))
}

export function useVales(
  filters: ValesFilter,
  page: number,
  caller: { role: Role; unidade: string | null },
  opts: { somenteAbertos: boolean },
) {
  const [data, setData] = useState<MapaResumo[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const resumos = await fetchMapasResumo(filters, caller, opts)
      setTotal(resumos.length)
      setData(resumos.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE))
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, page, caller.role, caller.unidade, opts.somenteAbertos])

  useEffect(() => { fetch() }, [fetch])

  return { data, total, loading, error, refetch: fetch }
}
