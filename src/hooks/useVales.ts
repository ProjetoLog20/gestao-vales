import { useCallback, useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { fetchPrazos } from '@/lib/db'
import { PAGE_SIZE } from '@/lib/constants'
import { linhaAbonada, abonoAgregado, resumirAcoes } from '@/lib/vale-abono'
import { addDiasISO } from '@/lib/utils'
import type { Vale, ValesFilter, MapaResumo, Role } from '@/types'

const valesCol = collection(db, 'vales')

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
export async function fetchMapasResumo(
  filters: ValesFilter,
  caller: { role: Role; unidade: string | null },
): Promise<MapaResumo[]> {
  const valesQuery = caller.role === 'admin'
    ? valesCol
    : query(valesCol, where('unidade', '==', caller.unidade ?? ''))

  const [valesSnap, prazos] = await Promise.all([getDocs(valesQuery), fetchPrazos()])
  const todas = valesSnap.docs.map(d => ({ id: d.id, ...d.data() }) as Vale)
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

export function useVales(filters: ValesFilter, page: number, caller: { role: Role; unidade: string | null }) {
  const [data, setData] = useState<MapaResumo[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const resumos = await fetchMapasResumo(filters, caller)
      setTotal(resumos.length)
      setData(resumos.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE))
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, page, caller.role, caller.unidade])

  useEffect(() => { fetch() }, [fetch])

  return { data, total, loading, error, refetch: fetch }
}
