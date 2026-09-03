import { useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Check, X, Trash2 } from 'lucide-react'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { MirroredScrollbar } from '@/components/ui/mirrored-scrollbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { updateColaborador, deleteColaborador } from '@/lib/db'
import { useToast } from '@/components/ui/use-toast'
import { useMirroredScroll } from '@/hooks/useMirroredScroll'
import { cn } from '@/lib/utils'
import { PAGE_SIZE } from '@/lib/constants'
import type { Colaborador } from '@/types'

interface ColaboradoresTableProps {
  data: Colaborador[]
  total: number
  page: number
  loading: boolean
  onPageChange: (p: number) => void
  onUpdated: () => void
}

type EditState = Pick<Colaborador, 'status' | 'promax' | 'nome' | 'filial' | 'funcao'>

const COLS = 6

// Mesmo padding compacto usado em ValesTable.tsx.
const HEAD_CLS = 'text-center h-7 py-1'
const CELL_CLS = 'py-1'

export function ColaboradoresTable({ data, total, page, loading, onPageChange, onUpdated }: ColaboradoresTableProps) {
  const { toast } = useToast()
  const totalPages = Math.ceil(total / PAGE_SIZE)
  const { tableElRef, bodyScrollRef, topScrollRef, scrollWidth, handleTopScroll, handleBodyScroll } = useMirroredScroll()
  const [editingId, setEditingId] = useState<number | null>(null)
  const [edit, setEdit] = useState<EditState | null>(null)
  const [salvando, setSalvando] = useState(false)

  function startEdit(c: Colaborador) {
    setEditingId(c.id!)
    setEdit({ status: c.status, promax: c.promax, nome: c.nome, filial: c.filial, funcao: c.funcao })
  }

  function cancelEdit() {
    setEditingId(null)
    setEdit(null)
  }

  async function saveEdit(id: number) {
    if (!edit) return
    if (!edit.nome.trim()) {
      toast({ title: 'Nome não pode ficar em branco', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await updateColaborador(id, edit)
      cancelEdit()
      onUpdated()
      toast({ title: 'Colaborador atualizado' })
    } catch (err) {
      toast({ title: 'Erro ao salvar', description: String(err), variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function handleDelete(c: Colaborador) {
    if (!confirm(`Remover ${c.nome} (matrícula ${c.matricula}) do cadastro?`)) return
    await deleteColaborador(c.id!)
    onUpdated()
    toast({ title: 'Colaborador removido' })
  }

  return (
    <div className="space-y-4">
      <MirroredScrollbar scrollRef={topScrollRef} scrollWidth={scrollWidth} onScroll={handleTopScroll} />

      <div className="rounded-md border bg-card">
        <Table ref={tableElRef} containerRef={bodyScrollRef} onContainerScroll={handleBodyScroll}>
          <TableHeader>
            <TableRow>
              <TableHead className={HEAD_CLS}>Matrícula</TableHead>
              <TableHead className={HEAD_CLS}>Status</TableHead>
              <TableHead className={HEAD_CLS}>Promax</TableHead>
              <TableHead className={HEAD_CLS}>Colaborador</TableHead>
              <TableHead className={HEAD_CLS}>Filial</TableHead>
              <TableHead className={HEAD_CLS}>Função</TableHead>
              <TableHead className={cn(HEAD_CLS, 'w-20')}>Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading
              ? Array.from({ length: 10 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: COLS + 1 }).map((_, j) => (
                    <TableCell key={j} className={CELL_CLS}><Skeleton className="h-4 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
              : data.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={COLS + 1} className="text-center text-muted-foreground py-8">
                      Nenhum colaborador encontrado
                    </TableCell>
                  </TableRow>
                )
                : data.map(c => {
                  const isEditing = editingId === c.id
                  return (
                    <TableRow key={c.id}>
                      <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{c.matricula}</TableCell>
                      {isEditing && edit
                        ? (
                          <>
                            <TableCell className={CELL_CLS}><Input className="h-7" value={edit.status} onChange={e => setEdit(p => p && { ...p, status: e.target.value })} /></TableCell>
                            <TableCell className={CELL_CLS}><Input className="h-7" value={edit.promax} onChange={e => setEdit(p => p && { ...p, promax: e.target.value })} /></TableCell>
                            <TableCell className={CELL_CLS}><Input className="h-7" value={edit.nome} onChange={e => setEdit(p => p && { ...p, nome: e.target.value })} /></TableCell>
                            <TableCell className={CELL_CLS}><Input className="h-7" value={edit.filial} onChange={e => setEdit(p => p && { ...p, filial: e.target.value })} /></TableCell>
                            <TableCell className={CELL_CLS}><Input className="h-7" value={edit.funcao} onChange={e => setEdit(p => p && { ...p, funcao: e.target.value })} /></TableCell>
                            <TableCell className={CELL_CLS}>
                              <div className="flex items-center justify-center gap-1">
                                <Button size="icon" variant="ghost" className="h-7 w-7" disabled={salvando} onClick={() => saveEdit(c.id!)} title="Salvar">
                                  <Check className="h-4 w-4 text-green-600" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7" disabled={salvando} onClick={cancelEdit} title="Cancelar">
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </>
                        )
                        : (
                          <>
                            <TableCell className={cn(CELL_CLS, 'text-xs')}>{c.status || '—'}</TableCell>
                            <TableCell className={cn(CELL_CLS, 'font-mono text-xs')}>{c.promax || '—'}</TableCell>
                            <TableCell className={cn(CELL_CLS, 'text-sm')}>{c.nome}</TableCell>
                            <TableCell className={cn(CELL_CLS, 'text-xs')}>{c.filial || '—'}</TableCell>
                            <TableCell className={cn(CELL_CLS, 'text-xs')}>{c.funcao || '—'}</TableCell>
                            <TableCell className={CELL_CLS}>
                              <div className="flex items-center justify-center gap-1">
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEdit(c)} title="Editar">
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleDelete(c)} title="Remover">
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </>
                        )}
                    </TableRow>
                  )
                })
            }
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{total} colaborador{total !== 1 ? 'es' : ''} encontrado{total !== 1 ? 's' : ''}</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(page - 1)}
            disabled={page === 0 || loading}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span>Pág. {page + 1} / {Math.max(1, totalPages)}</span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages - 1 || loading}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
