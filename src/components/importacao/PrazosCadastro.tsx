import { useEffect, useState } from 'react'
import { Clock, Pencil, Check, X, Trash2, Plus } from 'lucide-react'
import { fetchPrazos, fetchUnidades, upsertPrazo, deletePrazo } from '@/lib/db'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Prazo } from '@/types'

// Cadastro de prazo (em dias corridos, a partir da Emissão do vale) por
// unidade da Ambev — cada unidade define o seu prazo pra tratar no Promax
// antes do vale aprovar sozinho e faturar a transportadora, então isso não
// dá pra vir de nenhuma planilha, precisa ser digitado aqui uma vez.
export function PrazosCadastro() {
  const { toast } = useToast()
  const [prazos, setPrazos] = useState<Prazo[]>([])
  const [unidadesCadastradas, setUnidadesCadastradas] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const [novaUnidade, setNovaUnidade] = useState('')
  const [novoPrazo, setNovoPrazo] = useState('')
  const [salvando, setSalvando] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValor, setEditValor] = useState('')

  async function carregar() {
    setLoading(true)
    const [p, u] = await Promise.all([fetchPrazos(), fetchUnidades()])
    setPrazos(p)
    setUnidadesCadastradas(u)
    setLoading(false)
  }

  useEffect(() => { carregar() }, [])

  async function handleAdicionar(e: React.FormEvent) {
    e.preventDefault()
    const unidade = novaUnidade.trim()
    const dias = parseInt(novoPrazo, 10)
    if (!unidade || isNaN(dias) || dias <= 0) {
      toast({ title: 'Preencha a unidade e um prazo válido (em dias)', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await upsertPrazo(unidade, dias)
      setNovaUnidade('')
      setNovoPrazo('')
      await carregar()
      toast({ title: 'Prazo salvo' })
    } finally {
      setSalvando(false)
    }
  }

  function startEdit(p: Prazo) {
    setEditingId(p.id!)
    setEditValor(String(p.prazoDias))
  }

  async function saveEdit(p: Prazo) {
    const dias = parseInt(editValor, 10)
    if (isNaN(dias) || dias <= 0) {
      toast({ title: 'Prazo inválido', variant: 'destructive' })
      return
    }
    await upsertPrazo(p.unidade, dias)
    setEditingId(null)
    await carregar()
    toast({ title: 'Prazo atualizado' })
  }

  async function handleDelete(p: Prazo) {
    if (!confirm(`Remover o prazo cadastrado para "${p.unidade}"?`)) return
    await deletePrazo(p.id!)
    await carregar()
    toast({ title: 'Prazo removido' })
  }

  return (
    <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-white/70" />
          <h3 className="text-base font-semibold text-white">Prazos por Unidade</h3>
        </div>
      </div>

      <div className="p-6 space-y-4">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Prazo em dias corridos (a partir da Emissão do vale) que cada unidade da Ambev dá pra tratar no Promax antes do vale aprovar sozinho e faturar a transportadora. A tabela de Gestão de Vales usa isso pra mostrar quando um caso está perto de vencer.
        </p>

        <form onSubmit={handleAdicionar} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px] space-y-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Unidade</label>
            <Select value={novaUnidade} onValueChange={setNovaUnidade}>
              <SelectTrigger className="h-9"><SelectValue placeholder="Selecione a unidade" /></SelectTrigger>
              <SelectContent>
                {unidadesCadastradas.length === 0
                  ? <div className="px-2 py-1.5 text-xs text-muted-foreground">Nenhuma unidade cadastrada ainda</div>
                  : unidadesCadastradas.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="w-32 space-y-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Prazo (dias)</label>
            <Input
              type="number"
              min={1}
              placeholder="5"
              value={novoPrazo}
              onChange={e => setNovoPrazo(e.target.value)}
              className="h-9"
            />
          </div>
          <Button type="submit" disabled={salvando} className="h-9 gap-2">
            <Plus className="h-4 w-4" />
            Salvar
          </Button>
        </form>

        <div className="rounded-md border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unidade</TableHead>
                <TableHead className="w-32 text-center">Prazo (dias)</TableHead>
                <TableHead className="w-20 text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading
                ? <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">Carregando...</TableCell></TableRow>
                : prazos.length === 0
                  ? <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">Nenhum prazo cadastrado ainda</TableCell></TableRow>
                  : prazos.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="text-sm">{p.unidade}</TableCell>
                      <TableCell className="text-center">
                        {editingId === p.id
                          ? <Input type="number" min={1} className="h-7 w-20 mx-auto text-center" value={editValor} onChange={e => setEditValor(e.target.value)} />
                          : <span className="text-sm">{p.prazoDias}</span>
                        }
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          {editingId === p.id
                            ? (
                              <>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => saveEdit(p)} title="Salvar">
                                  <Check className="h-4 w-4 text-green-600" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(null)} title="Cancelar">
                                  <X className="h-4 w-4" />
                                </Button>
                              </>
                            )
                            : (
                              <>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(p)} title="Editar">
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDelete(p)} title="Remover">
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              </>
                            )
                          }
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
              }
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
