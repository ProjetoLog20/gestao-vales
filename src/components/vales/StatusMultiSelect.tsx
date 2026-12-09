import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { VALE_STATUS_OPTIONS } from '@/lib/constants'
import type { ValeStatus } from '@/types'

interface StatusMultiSelectProps {
  value: ValeStatus[]
  onChange: (v: ValeStatus[]) => void
}

// "Parcial Ambev" não é filtrável — é um agregado por mapa (ver
// lib/vale-abono.ts), não um ValeStatus de verdade (mesma ressalva que já
// valia pro Select antigo, de escolha única).
const OPCOES = VALE_STATUS_OPTIONS.filter(o => o.value !== 'parcial_ambev')

// Filtro de Status por checklist (em vez de Select de escolha única) — dá
// pra marcar, por exemplo, "Pendente" + "Em Análise" de uma vez. Segue o
// mesmo padrão visual do botão de Select ao lado (altura/borda), só que
// mostra um checklist no lugar de uma lista de opção única.
export function StatusMultiSelect({ value, onChange }: StatusMultiSelectProps) {
  const [open, setOpen] = useState(false)

  function toggle(status: ValeStatus) {
    onChange(value.includes(status) ? value.filter(s => s !== status) : [...value, status])
  }

  const label = value.length === 0
    ? 'Todos'
    : value.length === 1
      ? OPCOES.find(o => o.value === value[0])?.label ?? value[0]
      : `${value.length} selecionados`

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-9 w-40 items-center justify-between rounded-md border border-input bg-card px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-48 p-1">
        {OPCOES.map(o => (
          <label key={o.value} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent cursor-pointer">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-blue-600"
              checked={value.includes(o.value as ValeStatus)}
              onChange={() => toggle(o.value as ValeStatus)}
            />
            {o.label}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  )
}
