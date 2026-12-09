import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { ASSINATURA_OPTIONS } from '@/lib/constants'
import type { Assinatura } from '@/types'

interface AssinaturaMultiSelectProps {
  value: Assinatura[]
  onChange: (v: Assinatura[]) => void
}

// Mesmo componente/padrão do StatusMultiSelect, pra Assinatura — ver lá pro
// porquê do checklist em vez de Select de escolha única.
export function AssinaturaMultiSelect({ value, onChange }: AssinaturaMultiSelectProps) {
  const [open, setOpen] = useState(false)

  function toggle(assinatura: Assinatura) {
    onChange(value.includes(assinatura) ? value.filter(a => a !== assinatura) : [...value, assinatura])
  }

  const label = value.length === 0
    ? 'Todas'
    : value.length === 1
      ? ASSINATURA_OPTIONS.find(o => o.value === value[0])?.label ?? value[0]
      : `${value.length} selecionadas`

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
        {ASSINATURA_OPTIONS.map(o => (
          <label key={o.value} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent cursor-pointer">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-blue-600"
              checked={value.includes(o.value as Assinatura)}
              onChange={() => toggle(o.value as Assinatura)}
            />
            {o.label}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  )
}
