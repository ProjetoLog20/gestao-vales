import { useEffect, useState } from 'react'
import { Filter } from 'lucide-react'
import { fetchTitulosDistintos } from '@/lib/db'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface TituloFilterButtonProps {
  value: string[]
  onChange: (v: string[]) => void
  // "Unidade em foco" da tela (ver cicloUnidade em ValesPage.tsx) — null
  // (admin, ou usuário com 2+ unidades, sem escolher nenhuma ainda) mostra
  // a lista vazia com uma dica, em vez de misturar título de unidades
  // diferentes sem pedir.
  unidade: string | null
}

// Botãozinho de funil na coluna Título — lista os títulos que já existem na
// base (tipo o autofiltro do Excel) pra marcar um ou mais e ver só os vales
// que compõem aquele(s) boleto(s), em vez de precisar digitar o número de
// cor.
export function TituloFilterButton({ value, onChange, unidade }: TituloFilterButtonProps) {
  const [open, setOpen] = useState(false)
  const [todos, setTodos] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [busca, setBusca] = useState('')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set(value))

  // Busca a lista de novo toda vez que a unidade em foco muda — não a cada
  // abertura do popover. Título novo de uma importação feita durante a
  // sessão só aparece aqui depois de recarregar a página; troca aceitável
  // por esse custo.
  useEffect(() => {
    setLoading(true)
    fetchTitulosDistintos(unidade).then(setTodos).finally(() => setLoading(false))
  }, [unidade])

  // Só reseta seleção/busca (não recarrega a lista) toda vez que abre.
  useEffect(() => {
    if (!open) return
    setSelecionados(new Set(value))
    setBusca('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const visiveis = busca.trim()
    ? todos.filter(t => t.toLowerCase().includes(busca.trim().toLowerCase()))
    : todos
  const todosVisiveisMarcados = visiveis.length > 0 && visiveis.every(t => selecionados.has(t))

  function toggle(t: string) {
    setSelecionados(prev => {
      const next = new Set(prev)
      next.has(t) ? next.delete(t) : next.add(t)
      return next
    })
  }

  function toggleTodosVisiveis() {
    setSelecionados(prev => {
      const next = new Set(prev)
      for (const t of visiveis) todosVisiveisMarcados ? next.delete(t) : next.add(t)
      return next
    })
  }

  function aplicar() {
    onChange([...selecionados])
    setOpen(false)
  }

  function limpar() {
    onChange([])
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={e => e.stopPropagation()}
          title="Filtrar por título"
          className={cn(
            'inline-flex h-4 w-4 items-center justify-center rounded hover:bg-white/20 hover:text-white',
            value.length > 0 ? 'text-blue-300' : 'text-white/50',
          )}
        >
          <Filter className="h-3 w-3" fill={value.length > 0 ? 'currentColor' : 'none'} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-64 p-3" onClick={e => e.stopPropagation()}>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Filtrar por título</p>
          <Input
            autoFocus
            placeholder="Buscar na lista..."
            value={busca}
            onChange={e => setBusca(e.target.value)}
            className="h-8"
          />

          <div className="rounded-md border max-h-48 overflow-y-auto">
            {loading
              ? <p className="p-3 text-xs text-muted-foreground text-center">Carregando...</p>
              : !unidade
                ? <p className="p-3 text-xs text-muted-foreground text-center">Selecione uma unidade no filtro acima primeiro</p>
                : todos.length === 0
                  ? <p className="p-3 text-xs text-muted-foreground text-center">Nenhum título importado ainda</p>
                  : visiveis.length === 0
                    ? <p className="p-3 text-xs text-muted-foreground text-center">Nada encontrado</p>
                    : (
                    <div className="p-1">
                      <label className="flex items-center gap-2 rounded px-2 py-1.5 text-xs font-medium hover:bg-accent cursor-pointer">
                        <input type="checkbox" className="h-3.5 w-3.5 accent-blue-600" checked={todosVisiveisMarcados} onChange={toggleTodosVisiveis} />
                        Selecionar tudo{busca.trim() ? ' (filtrado)' : ''}
                      </label>
                      <div className="my-1 h-px bg-border" />
                      {visiveis.map(t => (
                        <label key={t} className="flex items-center gap-2 rounded px-2 py-1.5 text-xs font-mono hover:bg-accent cursor-pointer">
                          <input type="checkbox" className="h-3.5 w-3.5 accent-blue-600" checked={selecionados.has(t)} onChange={() => toggle(t)} />
                          {t}
                        </label>
                      ))}
                    </div>
                  )
            }
          </div>

          <div className="flex gap-2">
            <Button size="sm" className="h-7 flex-1" onClick={aplicar}>
              Aplicar{selecionados.size > 0 ? ` (${selecionados.size})` : ''}
            </Button>
            {value.length > 0 && <Button size="sm" variant="ghost" className="h-7" onClick={limpar}>Limpar</Button>}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
