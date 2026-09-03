import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Colaborador, ColaboradoresFilter } from '@/types'

interface ColaboradoresFiltersProps {
  value: ColaboradoresFilter
  onChange: (f: ColaboradoresFilter) => void
  all: Colaborador[] // usado só pra montar as opções de Filial/Função/Status
}

function options(all: Colaborador[], key: 'filial' | 'funcao' | 'status'): string[] {
  return [...new Set(all.map(c => c[key]).filter(Boolean))].sort()
}

export function ColaboradoresFilters({ value, onChange, all }: ColaboradoresFiltersProps) {
  const [local, setLocal] = useState<ColaboradoresFilter>(value)

  const filiais = useMemo(() => options(all, 'filial'), [all])
  const funcoes = useMemo(() => options(all, 'funcao'), [all])
  const statusList = useMemo(() => options(all, 'status'), [all])

  function apply() { onChange(local) }

  function clear() {
    const empty: ColaboradoresFilter = {}
    setLocal(empty)
    onChange(empty)
  }

  const hasFilters = Object.values(local).some(v => !!v)

  return (
    <div className="rounded-xl border border-[hsl(222,45%,14%)] bg-gradient-to-br from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)] dark:border-sidebar-border p-4">
      <div className="flex flex-wrap gap-3 items-end">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Buscar</label>
          <Input
            placeholder="Matrícula, nome ou Promax..."
            value={local.busca ?? ''}
            onChange={e => setLocal(p => ({ ...p, busca: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && apply()}
            className="h-9 w-56"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Filial</label>
          <Select
            value={local.filial ?? '__todas__'}
            onValueChange={v => setLocal(p => ({ ...p, filial: v === '__todas__' ? undefined : v }))}
          >
            <SelectTrigger className="h-9 w-36">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__todas__">Todas</SelectItem>
              {filiais.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Função</label>
          <Select
            value={local.funcao ?? '__todas__'}
            onValueChange={v => setLocal(p => ({ ...p, funcao: v === '__todas__' ? undefined : v }))}
          >
            <SelectTrigger className="h-9 w-40">
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__todas__">Todas</SelectItem>
              {funcoes.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs text-white/60 font-medium">Status</label>
          <Select
            value={local.status ?? '__todos__'}
            onValueChange={v => setLocal(p => ({ ...p, status: v === '__todos__' ? undefined : v }))}
          >
            <SelectTrigger className="h-9 w-36">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__todos__">Todos</SelectItem>
              {statusList.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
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
