import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { VALE_STATUS_OPTIONS } from '@/lib/constants'
import type { ValesFilter, ValeStatus } from '@/types'

interface ValesFiltersProps {
  value: ValesFilter
  onChange: (f: ValesFilter) => void
}

export function ValesFilters({ value, onChange }: ValesFiltersProps) {
  const [local, setLocal] = useState<ValesFilter>(value)

  // O filtro de Título pode mudar por fora (botão na coluna da tabela, ver
  // ValesTable) — sem isso, o campo "Buscar" desse painel apagaria essa
  // escolha na próxima vez que fosse usado, e o "Limpar" não apareceria.
  useEffect(() => { setLocal(value) }, [value])

  function apply() { onChange(local) }

  function clear() {
    const empty: ValesFilter = {}
    setLocal(empty)
    onChange(empty)
  }

  // Array vazio (ex.: titulos: []) é "truthy" em JS — sem esse tratamento,
  // "Limpar" ficaria sempre visível depois da primeira vez que o filtro de
  // título (ver TituloFilterButton) fosse usado e desmarcado.
  const hasFilters = Object.values(local).some(v => Array.isArray(v) ? v.length > 0 : !!v)

  return (
    <div className="rounded-xl border border-[hsl(222,45%,14%)] bg-gradient-to-br from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)] dark:border-sidebar-border p-4">
      <div className="flex flex-wrap gap-3 items-end">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Vale</label>
          <Input
            placeholder="Nº do vale..."
            value={local.vale ?? ''}
            onChange={e => setLocal(p => ({ ...p, vale: e.target.value }))}
            className="h-9 w-28"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Mapa</label>
          <Input
            placeholder="Nº do mapa..."
            value={local.mapa ?? ''}
            onChange={e => setLocal(p => ({ ...p, mapa: e.target.value }))}
            className="h-9 w-28"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Placa</label>
          <Input
            placeholder="AAA0000"
            value={local.placa ?? ''}
            onChange={e => setLocal(p => ({ ...p, placa: e.target.value.toUpperCase() }))}
            className="h-9 w-28"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Status</label>
          <Select
            value={local.status ?? '__todos__'}
            onValueChange={v => setLocal(p => ({ ...p, status: v === '__todos__' ? undefined : v as ValeStatus }))}
          >
            <SelectTrigger className="h-9 w-36">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__todos__">Todos</SelectItem>
              {/* "Parcial Ambev" não é filtrável ainda — é um agregado por
                  mapa (ver lib/vale-abono.ts), não um ValeStatus de verdade. */}
              {VALE_STATUS_OPTIONS.filter(o => o.value !== 'parcial_ambev').map(o => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Motorista</label>
          <Input
            placeholder="Nome do motorista..."
            value={local.motorista ?? ''}
            onChange={e => setLocal(p => ({ ...p, motorista: e.target.value }))}
            className="h-9 w-48"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">De</label>
          <Input
            type="date"
            value={local.dateFrom ?? ''}
            onChange={e => setLocal(p => ({ ...p, dateFrom: e.target.value || undefined }))}
            className="h-9 w-36"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Até</label>
          <Input
            type="date"
            value={local.dateTo ?? ''}
            onChange={e => setLocal(p => ({ ...p, dateTo: e.target.value || undefined }))}
            className="h-9 w-36"
          />
        </div>

        <div className="flex items-end gap-2">
          <Button onClick={apply} size="sm" className="h-9 gap-2">
            <Search className="h-4 w-4" />
            Buscar
          </Button>
          {hasFilters && (
            <Button onClick={clear} size="sm" variant="ghost" className="h-9 gap-2 text-white/70 hover:text-white hover:bg-white/10">
              <X className="h-4 w-4" />
              Limpar
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
