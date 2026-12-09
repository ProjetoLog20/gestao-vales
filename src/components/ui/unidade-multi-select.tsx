import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface UnidadeMultiSelectProps {
  options: string[]
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  emptyText?: string
  className?: string
}

// Checklist genérico de unidades (mesmo padrão visual de StatusMultiSelect/
// AssinaturaMultiSelect) — usado na tela de Usuários pra liberar mais de uma
// unidade por login (ver UsuariosPage.tsx).
export function UnidadeMultiSelect({ options, value, onChange, placeholder = 'Selecione...', emptyText = 'Nenhuma unidade cadastrada ainda', className }: UnidadeMultiSelectProps) {
  const [open, setOpen] = useState(false)

  function toggle(opt: string) {
    onChange(value.includes(opt) ? value.filter(v => v !== opt) : [...value, opt])
  }

  const label = value.length === 0 ? placeholder : value.length === 1 ? value[0] : `${value.length} unidades selecionadas`

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn('flex h-9 w-full items-center justify-between rounded-md border border-input bg-card px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2', className)}
        >
          <span className={cn('truncate', value.length === 0 && 'text-muted-foreground')}>{label}</span>
          <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1 max-h-64 overflow-y-auto">
        {options.length === 0
          ? <div className="px-2 py-1.5 text-xs text-muted-foreground">{emptyText}</div>
          : options.map(o => (
            <label key={o} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent cursor-pointer">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-blue-600"
                checked={value.includes(o)}
                onChange={() => toggle(o)}
              />
              {o}
            </label>
          ))
        }
      </PopoverContent>
    </Popover>
  )
}
