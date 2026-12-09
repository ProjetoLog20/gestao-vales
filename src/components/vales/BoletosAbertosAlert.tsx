import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { fetchNotasDebito } from '@/lib/db'
import { cn, diffDiasISO, formatDate, hojeISO } from '@/lib/utils'

interface BoletosAbertosAlertProps {
  // null = sem unidade em foco (admin sem escolher uma no filtro) — não dá
  // pra saber de qual unidade checar, não mostra nada.
  unidade: string | null
}

type Estado =
  | { tipo: 'nenhum' }
  | { tipo: 'generico' } // tem ND aberta, mas sem vencimento (planilha antiga) ou vencimento ainda longe
  | { tipo: 'vencendo'; dias: number; data: string }
  | { tipo: 'vencido'; dias: number; data: string }

const DIAS_ALERTA_VENCIMENTO = 3

// Aviso simples ao lado das abas (ver ValesPage.tsx) — some sozinho assim
// que a última Nota de Débito em aberto dessa unidade for fechada (ver
// NotaDebitoPage.tsx). Escala a mensagem conforme o boleto (vencimento,
// ver NotaDebitoResumo em types/index.ts) mais próximo de vencer entre as ND
// em aberto dessa unidade — vencido fica vermelho, vencendo em poucos dias
// fica mais chamativo, senão é só o aviso genérico de sempre. Reconsultado
// toda vez que a página monta de novo (troca de aba/navegação).
export function BoletosAbertosAlert({ unidade }: BoletosAbertosAlertProps) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'nenhum' })

  useEffect(() => {
    if (!unidade) { setEstado({ tipo: 'nenhum' }); return }
    let cancelado = false
    fetchNotasDebito().then(nds => {
      if (cancelado) return
      const abertas = nds.filter(nd => nd.unidade === unidade && nd.status === 'aberta')
      if (abertas.length === 0) { setEstado({ tipo: 'nenhum' }); return }

      const comVencimento = abertas.filter((nd): nd is typeof nd & { vencimento: string } => !!nd.vencimento)
      if (comVencimento.length === 0) { setEstado({ tipo: 'generico' }); return }

      const maisProxima = comVencimento.reduce((min, nd) => (nd.vencimento < min.vencimento ? nd : min))
      const dias = diffDiasISO(hojeISO(), maisProxima.vencimento)
      if (dias < 0) setEstado({ tipo: 'vencido', dias: -dias, data: maisProxima.vencimento })
      else if (dias <= DIAS_ALERTA_VENCIMENTO) setEstado({ tipo: 'vencendo', dias, data: maisProxima.vencimento })
      else setEstado({ tipo: 'generico' })
    })
    return () => { cancelado = true }
  }, [unidade])

  if (estado.tipo === 'nenhum') return null

  const texto = estado.tipo === 'vencido'
    ? `Boleto venceu há ${estado.dias} dia${estado.dias !== 1 ? 's' : ''} (${formatDate(estado.data)}) — feche a ND`
    : estado.tipo === 'vencendo'
      ? estado.dias === 0
        ? `Boleto vence hoje (${formatDate(estado.data)})`
        : `Boleto vence em ${estado.dias} dia${estado.dias !== 1 ? 's' : ''} (${formatDate(estado.data)})`
      : 'Você tem boletos em aberto'

  const urgente = estado.tipo === 'vencido' || estado.tipo === 'vencendo'

  return (
    <Link
      to="/vales/nota-debito"
      className={cn(
        'inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors',
        urgente
          ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400 dark:hover:bg-red-950/60'
          : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400 dark:hover:bg-amber-950/60',
      )}
    >
      <AlertTriangle className="h-4 w-4" />
      {texto}
    </Link>
  )
}
