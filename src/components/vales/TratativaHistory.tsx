import { ArrowRight, User } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from './StatusBadge'
import { formatDate } from '@/lib/utils'
import type { Tratativa } from '@/types'

interface TratativaHistoryProps {
  data: Tratativa[]
  loading: boolean
  // Ver StatusBadge.tsx — mesma placa pro mapa inteiro, então vale pra todo
  // o histórico dele.
  isFreteiro?: boolean
}

function formatDateTime(ts: string) {
  const d = new Date(ts)
  return `${formatDate(d.toISOString().split('T')[0])} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

export function TratativaHistory({ data, loading, isFreteiro }: TratativaHistoryProps) {
  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
      </div>
    )
  }

  if (data.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma tratativa registrada ainda.</p>
  }

  return (
    <div className="space-y-3">
      {data.map(t => (
        <div key={t.id} className="rounded-md border p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm flex-wrap">
            <StatusBadge status={t.statusAnterior} isFreteiro={isFreteiro} />
            <ArrowRight className="h-3 w-3 text-muted-foreground" />
            <StatusBadge status={t.statusNovo} isFreteiro={isFreteiro} />
            <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(t.criadoEm)}</span>
          </div>

          {t.observacao && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{t.observacao}</p>
          )}

          {t.usuarioEmail && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <User className="h-3 w-3" />
              {t.usuarioEmail}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
