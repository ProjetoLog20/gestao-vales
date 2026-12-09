import { useEffect, useState } from 'react'
import { Truck, Trash2, Plus, Info } from 'lucide-react'
import { fetchFreteiros, addFreteiro, removeFreteiro } from '@/lib/db'
import { useToast } from '@/components/ui/use-toast'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { UnidadeField } from '@/components/importacao/UnidadeField'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Freteiro } from '@/types'

// Cadastro manual de freteiros (motorista terceirizado sem matrícula no
// Promax) — identificado só pela placa do veículo, por isso não entra no
// cadastro de Colaboradores (que casa pela matrícula). Primeira versão: só
// adicionar/remover placa, sem mais detalhe (ver Freteiro em types/index.ts).
export function FreteirosCadastro() {
  const { toast } = useToast()
  const { role, unidades } = useAuth()
  const isAdmin = role === 'admin'
  // Mesmo critério de ColaboradoresTable.tsx: Unidade aparece pra admin ou
  // pra quem tem 2+ unidades liberadas; Ações continua admin-only.
  const mostrarColunaUnidade = isAdmin || unidades.length > 1
  const COLS = 1 + (mostrarColunaUnidade ? 1 : 0) + (isAdmin ? 1 : 0)
  const [freteiros, setFreteiros] = useState<Freteiro[]>([])
  const [loading, setLoading] = useState(true)

  const [novaPlaca, setNovaPlaca] = useState('')
  const [unidadeNova, setUnidadeNova] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    setLoading(true)
    setFreteiros(await fetchFreteiros())
    setLoading(false)
  }

  useEffect(() => { carregar() }, [])

  async function handleAdicionar(e: React.FormEvent) {
    e.preventDefault()
    const placa = novaPlaca.trim()
    if (!placa) {
      toast({ title: 'Informe a placa', variant: 'destructive' })
      return
    }
    if (!unidadeNova) {
      toast({ title: 'Selecione a unidade', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await addFreteiro(placa, unidadeNova)
      setNovaPlaca('')
      await carregar()
      toast({ title: 'Placa cadastrada' })
    } finally {
      setSalvando(false)
    }
  }

  async function handleRemover(f: Freteiro) {
    if (!confirm(`Remover a placa "${f.placa}" do cadastro de freteiros?`)) return
    await removeFreteiro(f.placa)
    await carregar()
    toast({ title: 'Placa removida' })
  }

  return (
    <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
        <div className="flex items-center gap-2">
          <Truck className="h-5 w-5 text-white/70" />
          <h3 className="text-base font-semibold text-white">Cadastro de Freteiros</h3>
        </div>
      </div>

      <div className="p-6 space-y-4">
        <div className="flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-700/30 rounded-lg p-3 border border-gray-200/30 dark:border-gray-700/30">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-500" />
          Freteiro é o motorista terceirizado que não tem matrícula no Promax, então não entra no cadastro de Colaboradores — é identificado só pela placa do veículo. Cadastro manual, uma placa por vez.
        </div>

        <form onSubmit={handleAdicionar} className="flex flex-wrap items-end gap-3">
          <div className="w-40 space-y-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Placa</label>
            <Input
              placeholder="AAA0000"
              value={novaPlaca}
              onChange={e => setNovaPlaca(e.target.value.toUpperCase())}
              className="h-9"
            />
          </div>
          <UnidadeField value={unidadeNova} onChange={setUnidadeNova} className="w-full sm:w-56" />
          <Button type="submit" disabled={salvando} className="h-9 gap-2">
            <Plus className="h-4 w-4" />
            Adicionar
          </Button>
        </form>

        <div className="rounded-md border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placa</TableHead>
                {mostrarColunaUnidade && <TableHead>Unidade</TableHead>}
                {isAdmin && <TableHead className="w-20 text-center">Ações</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading
                ? <TableRow><TableCell colSpan={COLS} className="text-center text-muted-foreground py-6">Carregando...</TableCell></TableRow>
                : freteiros.length === 0
                  ? <TableRow><TableCell colSpan={COLS} className="text-center text-muted-foreground py-6">Nenhum freteiro cadastrado ainda</TableCell></TableRow>
                  : freteiros.map(f => (
                    <TableRow key={f.placa}>
                      <TableCell className="text-sm font-mono">{f.placa}</TableCell>
                      {mostrarColunaUnidade && <TableCell className="text-xs">{f.unidade || '—'}</TableCell>}
                      {isAdmin && (
                        <TableCell>
                          <div className="flex items-center justify-center">
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleRemover(f)} title="Remover">
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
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
