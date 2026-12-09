import { useState } from 'react'
import { Filter } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

interface AcaoFilterButtonProps {
  title: string
  options: readonly string[]
  value: string[]
  onChange: (v: string[]) => void
}

// Funil igual ao da coluna Título (ver TituloFilterButton.tsx), só que pras
// colunas Ação TP/Ação Ambev — domínio fechado e pequeno (ver ACAO_OPTIONS
// em lib/constants.ts), então não precisa buscar nada do backend: marca/
// desmarca já aplica na hora, filtrando dentro do período em foco igual o
// resto da tela (ver matchesMapa em useVales.ts).
export function AcaoFilterButton({ title, options, value, onChange }: AcaoFilterButtonProps) {
  const [open, setOpen] = useState(false)

  function toggle(o: string) {
    onChange(value.includes(o) ? value.filter(v => v !== o) : [...value, o])
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={e => e.stopPropagation()}
          title={title}
          className={cn(
            'inline-flex h-4 w-4 items-center justify-center rounded hover:bg-white/20 hover:text-white',
            value.length > 0 ? 'text-blue-300' : 'text-white/50',
          )}
        >
          <Filter className="h-3 w-3" fill={value.length > 0 ? 'currentColor' : 'none'} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-44 p-1" onClick={e => e.stopPropagation()}>
        {options.map(o => (
          <label key={o} className="flex items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-accent cursor-pointer">
            <input type="checkbox" className="h-3.5 w-3.5 accent-blue-600" checked={value.includes(o)} onChange={() => toggle(o)} />
            {o}
          </label>
        ))}
        {value.length > 0 && (
          <button
            type="button"
            className="w-full text-left px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent rounded"
            onClick={() => onChange([])}
          >
            Limpar
          </button>
        )}
      </PopoverContent>
    </Popover>
  )
}
