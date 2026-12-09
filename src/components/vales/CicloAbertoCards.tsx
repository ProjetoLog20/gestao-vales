import { useEffect, useState } from 'react'
import { fetchUltimoFaturamento, fetchValesDesde } from '@/lib/db'
import { linhaAbonada, abonoAgregado } from '@/lib/vale-abono'
import { formatCurrency, formatDate, addDiasISO } from '@/lib/utils'
import type { Vale } from '@/types'

interface Bucket { count: number; valor: number }

function bucketVazio(): Bucket {
  return { count: 0, valor: 0 }
}

// Agrupa os vales do ciclo aberto (ver comentário na rota GET
// /api/vales/ultimo-faturamento no backend) em 4 totais, iguais aos status
// que já existem (ver VALE_STATUS_OPTIONS em lib/constants.ts — "tratado" já
// é rotulado "Desconto Equipe" na tela). Mapa com abono PARCIAL soma em dois
// lugares de propósito: a parte abonada entra em "Abonado Ambev", o resto
// (ainda cobrado de alguém) entra em "Desconto Equipe" — pedido explícito,
// não é bug.
function computarBuckets(vales: Vale[], unidade: string) {
  const porMapa = new Map<string, Vale[]>()
  for (const v of vales) {
    if (v.unidade !== unidade) continue
    const grupo = porMapa.get(v.mapa) ?? []
    grupo.push(v)
    porMapa.set(v.mapa, grupo)
  }

  const pendente = bucketVazio()
  const abonado = bucketVazio()
  const absorvido = bucketVazio()
  const descontoEquipe = bucketVazio()

  for (const linhas of porMapa.values()) {
    const principal = linhas[0]
    const abono = abonoAgregado(linhas)
    const valorTotal = linhas.reduce((s, l) => s + l.valor, 0)
    const valorAbonado = linhas.reduce((s, l) => s + (linhaAbonada(l) ? l.valor : 0), 0)

    if (abono === 'total') {
      abonado.count++; abonado.valor += valorTotal
    } else if (abono === 'parcial') {
      abonado.count++; abonado.valor += valorAbonado
      descontoEquipe.count++; descontoEquipe.valor += valorTotal - valorAbonado
    } else if (principal.status === 'pendente' || principal.status === 'em_analise') {
      pendente.count++; pendente.valor += valorTotal
    } else if (principal.status === 'absorvido') {
      absorvido.count++; absorvido.valor += valorTotal
    } else if (principal.status === 'tratado') {
      descontoEquipe.count++; descontoEquipe.valor += valorTotal
    }
    // abono_futuro não entra aqui — por definição já tem título (ver
    // comentário na rota), então não deveria aparecer num ciclo "aberto".
  }

  return { pendente, abonado, absorvido, descontoEquipe }
}

interface MiniCardProps {
  label: string
  bucket: Bucket
  colorClass: string
}

function MiniCard({ label, bucket, colorClass }: MiniCardProps) {
  return (
    <div className={`rounded-xl border px-3 py-2 ${colorClass}`}>
      <div className="text-xs font-medium opacity-80">{label}</div>
      <div className="text-base font-bold">{formatCurrency(bucket.valor)}</div>
      <div className="text-xs opacity-70">{bucket.count} mapa{bucket.count !== 1 ? 's' : ''}</div>
    </div>
  )
}

interface CicloAbertoCardsProps {
  // null = admin sem unidade escolhida no filtro — não dá pra somar ciclo de
  // faturamento de unidades diferentes juntas, então não mostra nada.
  unidade: string | null
}

export function CicloAbertoCards({ unidade }: CicloAbertoCardsProps) {
  const [loading, setLoading] = useState(true)
  const [ultimoFaturamento, setUltimoFaturamento] = useState<string | null>(null)
  const [buckets, setBuckets] = useState<ReturnType<typeof computarBuckets> | null>(null)

  useEffect(() => {
    if (!unidade) { setBuckets(null); return }
    let cancelado = false
    setLoading(true)
    ;(async () => {
      const ultimo = await fetchUltimoFaturamento(unidade)
      const dateFrom = ultimo.data ? addDiasISO(ultimo.data, 1) : undefined
      const vales = await fetchValesDesde(dateFrom)
      if (cancelado) return
      setUltimoFaturamento(ultimo.data)
      setBuckets(computarBuckets(vales, unidade))
      setLoading(false)
    })()
    return () => { cancelado = true }
  }, [unidade])

  if (!unidade) {
    return (
      <p className="text-xs text-gray-400 dark:text-gray-500">
        Selecione uma unidade no filtro acima pra ver o resumo do ciclo aberto.
      </p>
    )
  }

  if (loading || !buckets) {
    return <p className="text-xs text-gray-400 dark:text-gray-500">Carregando resumo do ciclo aberto...</p>
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-400 dark:text-gray-500">
        Ciclo aberto {ultimoFaturamento ? `desde ${formatDate(addDiasISO(ultimoFaturamento, 1))} (depois do último título, de ${formatDate(ultimoFaturamento)})` : '(ainda não faturou nenhum título nessa unidade)'}:
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <MiniCard label="Pendente de tratativa" bucket={buckets.pendente} colorClass="bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800/40 dark:text-gray-300 dark:border-gray-700" />
        <MiniCard label="Abonado Ambev" bucket={buckets.abonado} colorClass="bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900" />
        <MiniCard label="Absorvido" bucket={buckets.absorvido} colorClass="bg-red-100 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900" />
        <MiniCard label="Desconto Equipe" bucket={buckets.descontoEquipe} colorClass="bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900" />
      </div>
    </div>
  )
}
