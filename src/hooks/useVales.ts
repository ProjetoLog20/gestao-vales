import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { fetchPrazos, fetchFreteiros } from '@/lib/db'
import { PAGE_SIZE } from '@/lib/constants'
import { abonoAgregado, resumirAcoes, statusEfetivo, assinaturaEfetiva } from '@/lib/vale-abono'
import { addDiasISO } from '@/lib/utils'
import type { Vale, ValesFilter, MapaResumo, Role } from '@/types'

// Filtra pelo MAPA inteiro (grupo de linhas), não linha a linha — importante
// pros campos que podem variar entre os itens de um mesmo mapa (status
// "Abonado Ambev", Item Tipo, Ação Transportadora, Ação 1º Nível): o mapa
// entra no resultado se QUALQUER linha dele bater no filtro. Isso evita que
// o valor total (ver toMapaResumo) fique errado por causa de linhas que
// ficariam de fora se o filtro fosse aplicado linha a linha.
function matchesMapa(linhas: Vale[], f: ValesFilter, placasFreteiro: Set<string>): boolean {
  const principal = linhas[0]
  if (f.vale && !principal.vale.toLowerCase().includes(f.vale.toLowerCase())) return false
  if (f.mapa && !principal.mapa.toLowerCase().includes(f.mapa.toLowerCase())) return false
  if (f.placa && !principal.placa.toLowerCase().includes(f.placa.toLowerCase())) return false
  if (f.motorista && !principal.motorista.toLowerCase().includes(f.motorista.toLowerCase())) return false
  if (f.ajudante) {
    const termo = f.ajudante.toLowerCase()
    const bateAjudante1 = principal.ajudante1?.toLowerCase().includes(termo) ?? false
    const bateAjudante2 = principal.ajudante2?.toLowerCase().includes(termo) ?? false
    if (!bateAjudante1 && !bateAjudante2) return false
  }
  if (f.unidade && principal.unidade !== f.unidade) return false
  if (f.dateFrom && (!principal.data || principal.data < f.dateFrom)) return false
  if (f.dateTo && (!principal.data || principal.data > f.dateTo)) return false
  if (f.titulos && f.titulos.length > 0 && !f.titulos.includes(principal.titulo ?? '')) return false

  // Status EFETIVO — igual ao que a tabela mostra (ver statusEfetivo em
  // lib/vale-abono.ts): quando TODAS as linhas do mapa já foram abonadas
  // pela Ambev, isso manda mais que o status manual da tratativa — senão
  // um mapa gravado como "Pendente" mas 100% abonado passava pelo filtro de
  // Pendente e aparecia na tela com o badge verde "Abonado Ambev", mesmo
  // sem esse status estar marcado no filtro.
  const abono = abonoAgregado(linhas)
  const statusEf = statusEfetivo(abono, principal.status)

  // Mapa entra se o status EFETIVO bater em QUALQUER um dos marcados (OR).
  if (f.statuses && f.statuses.length > 0 && !f.statuses.includes(statusEf)) return false

  if (f.assinaturas && f.assinaturas.length > 0) {
    const assinaturaEf = assinaturaEfetiva({
      abono, status: principal.status, assinatura: principal.assinatura ?? 'nok', placa: principal.placa, placasFreteiro,
    })
    if (!f.assinaturas.includes(assinaturaEf)) return false
  }
  if (f.itemTipo && !linhas.some(l => l.itemTipo === f.itemTipo)) return false
  if (f.acaoTransportadora && f.acaoTransportadora.length > 0 && !linhas.some(l => f.acaoTransportadora!.includes(l.acaoTransportadora))) return false
  if (f.acao1Nivel && f.acao1Nivel.length > 0 && !linhas.some(l => f.acao1Nivel!.includes(l.acao1Nivel))) return false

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
    unidade: principal.unidade,
    placa: principal.placa,
    status: principal.status,
    // Valor gravado (bruto) — quem exibe calcula o EFETIVO por cima disso
    // (ver comentário em MapaResumo.assinatura). "?? 'nok'" é só defesa pra
    // vale antigo gravado antes desse campo existir.
    assinatura: principal.assinatura ?? 'nok',
    data: principal.data,
    motorista: principal.motorista,
    ajudante1: principal.ajudante1,
    ajudante2: principal.ajudante2,
    valorTotal: linhas.reduce((soma, l) => soma + l.valor, 0),
    abono: abonoAgregado(linhas),
    acaoTransportadora: resumirAcoes(linhas.map(l => l.acaoTransportadora)),
    acaoAmbev: resumirAcoes(linhas.map(l => l.acao1Nivel)),
    titulo: principal.titulo,
    dataLimite,
    lancadoGinfo: principal.lancadoGinfo,
    lancadoGinfoEm: principal.lancadoGinfoEm,
  }
}

// `caller` não decide mais o escopo da consulta (o backend escopa pela
// sessão — ver server/src/lib/autorizacao.ts — nunca por algo que o
// cliente possa forjar); mantido na assinatura só pra não mudar quem já
// chama isso. Admin vê tudo, unidade só a própria.
//
// A busca em si tenta ser o mais restrita possível DIRETO na consulta ao
// backend (não só filtrar na tela depois de baixar tudo — ver README):
//
//  1. Título selecionado no filtro → busca só por esses títulos. É uma
//     busca específica (alguém procurando o que compõe um boleto — ver
//     TituloFilterButton.tsx), então ignora período: um título de boleto já
//     fechado quase sempre está fora do período corrente mesmo, e é
//     exatamente por isso que precisa aparecer.
//  2. Período (De/Até do filtro) → restringe por data direto na consulta. A
//     tela sempre mantém um De preenchido sozinha (mês corrente, ou desde o
//     início do ciclo aberto se esse ainda não fechou — ver ValesPage.tsx),
//     então isso cobre o caso comum; De/Até continuam ajustáveis à mão.
//  3. Nenhuma das anteriores → busca tudo (só a unidade, pro não-admin).
//
// Em todo caso o matchesMapa abaixo roda por cima do resultado e garante a
// resposta certa de qualquer jeito — essas restrições na consulta são só
// uma otimização de custo, nunca a única linha de defesa.
export async function fetchMapasResumo(
  filters: ValesFilter,
  _caller: { role: Role; unidades: string[] },
): Promise<MapaResumo[]> {
  async function buscarDocs(): Promise<Vale[]> {
    const params = new URLSearchParams()
    filters.titulos?.forEach(t => params.append('titulo', t))
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters.dateTo) params.set('dateTo', filters.dateTo)

    return apiFetch<Vale[]>(`/api/vales?${params.toString()}`)
  }

  const [todas, prazos, freteiros] = await Promise.all([buscarDocs(), fetchPrazos(), fetchFreteiros()])
  const prazosPorUnidade = new Map(prazos.map(p => [p.unidade, p.prazoDias]))
  const placasFreteiro = new Set(freteiros.map(f => f.placa))

  const porMapa = new Map<string, Vale[]>()
  for (const v of todas) {
    const grupo = porMapa.get(v.mapa) ?? []
    grupo.push(v)
    porMapa.set(v.mapa, grupo)
  }

  const resumos: MapaResumo[] = []
  for (const linhas of porMapa.values()) {
    if (matchesMapa(linhas, filters, placasFreteiro)) resumos.push(toMapaResumo(linhas, prazosPorUnidade))
  }
  return resumos.sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''))
}

export function useVales(
  filters: ValesFilter,
  page: number,
  caller: { role: Role; unidades: string[] },
) {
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
  }, [filters, page, caller.role, caller.unidades])

  useEffect(() => { fetch() }, [fetch])

  return { data, total, loading, error, refetch: fetch }
}
