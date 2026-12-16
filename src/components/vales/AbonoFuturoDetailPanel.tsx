import { useEffect, useState } from 'react'
import { X, Trash2 } from 'lucide-react'
import {
  fetchAbonoFuturoDetalhe, registrarRecuperacaoAbonoFuturo, removerRecuperacaoAbonoFuturo,
  encerrarAbonoFuturo, reabrirAbonoFuturo, removerAbonoFuturo,
} from '@/lib/db'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { cn, formatCurrency, formatDate, hojeISO } from '@/lib/utils'
import type { AbonoFuturoResumo, AbonoFuturoRecuperacao } from '@/types'

interface AbonoFuturoDetailPanelProps {
  mapa: string
  unidade: string
  onClose: () => void
  onUpdated?: () => void
}

export function AbonoFuturoDetailPanel({ mapa, unidade, onClose, onUpdated }: AbonoFuturoDetailPanelProps) {
  const { user } = useAuth()
  const { toast } = useToast()

  const [abono, setAbono] = useState<AbonoFuturoResumo | null>(null)
  const [recuperacoes, setRecuperacoes] = useState<AbonoFuturoRecuperacao[]>([])
  const [loading, setLoading] = useState(true)

  const [valor, setValor] = useState('')
  const [data, setData] = useState(hojeISO())
  const [descricao, setDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function load() {
    setLoading(true)
    const res = await fetchAbonoFuturoDetalhe(mapa, unidade)
    setAbono(res?.abono ?? null)
    setRecuperacoes(res?.recuperacoes ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [mapa, unidade])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  async function handleAddRecuperacao(e: React.FormEvent) {
    e.preventDefault()
    const valorNum = Number(valor.replace(',', '.'))
    if (!valorNum || valorNum <= 0) {
      toast({ title: 'Valor inválido', description: 'Informe um valor maior que zero.', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await registrarRecuperacaoAbonoFuturo(mapa, unidade, valorNum, data, descricao.trim() || null, user?.email ?? null)
      setValor('')
      setDescricao('')
      await load()
      onUpdated?.()
      toast({ title: 'Recuperação registrada' })
    } finally {
      setSalvando(false)
    }
  }

  async function handleRemoverRecuperacao(recId: string) {
    await removerRecuperacaoAbonoFuturo(mapa, unidade, recId)
    await load()
    onUpdated?.()
  }

  async function handleEncerrar() {
    await encerrarAbonoFuturo(mapa, unidade)
    await load()
    onUpdated?.()
    toast({ title: 'Abono futuro encerrado' })
  }

  async function handleReabrir() {
    await reabrirAbonoFuturo(mapa, unidade)
    await load()
    onUpdated?.()
    toast({ title: 'Abono futuro reaberto' })
  }

  async function handleExcluir() {
    if (!window.confirm('Excluir este abono futuro? Isso NÃO apaga o vale, só remove o registro de controle (ex.: foi classificado como Abono Futuro por engano). Sem volta.')) return
    await removerAbonoFuturo(mapa, unidade)
    onUpdated?.()
    onClose()
    toast({ title: 'Abono futuro excluído' })
  }

  if (loading) {
    return <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
  }

  if (!abono) {
    return (
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Esse mapa não tem abono futuro registrado.</p>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}><X className="h-4 w-4" /></Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-mono">Mapa {mapa}</CardTitle>
            <div className="flex items-center gap-2">
              <span className={cn(
                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                abono.status === 'aberto'
                  ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900'
                  : 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800/40 dark:text-gray-400 dark:border-gray-700',
              )}>
                {abono.status === 'aberto' ? 'Aberto' : 'Encerrado'}
              </span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}><X className="h-4 w-4" /></Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <div><dt className="text-muted-foreground">Vale (atual)</dt><dd className="font-mono font-medium">{abono.vale ?? '—'}</dd></div>
            <div><dt className="text-muted-foreground">Placa</dt><dd className="font-mono">{abono.placa ?? '—'}</dd></div>
            <div><dt className="text-muted-foreground">Motorista</dt><dd>{abono.motorista ?? '—'}</dd></div>
            <div><dt className="text-muted-foreground">Data</dt><dd>{formatDate(abono.data)}</dd></div>
          </dl>

          <Separator className="my-4" />

          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Valor indevido</span>
              <span className="font-semibold">{formatCurrency(abono.valorIndevido)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Recuperado até aqui</span>
              <span className="font-semibold text-green-600 dark:text-green-400">{formatCurrency(abono.valorRecuperado)}</span>
            </div>
            <div className="flex items-center justify-between text-base font-semibold pt-1">
              <span>Saldo pendente</span>
              <span className={abono.saldoPendente > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-green-600 dark:text-green-400'}>
                {formatCurrency(abono.saldoPendente)}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {abono.status === 'aberto'
              ? <Button variant="outline" size="sm" onClick={handleEncerrar} className="w-full">Encerrar abono futuro</Button>
              : <Button variant="outline" size="sm" onClick={handleReabrir} className="w-full">Reabrir abono futuro</Button>
            }
            <Button
              variant="ghost"
              size="sm"
              onClick={handleExcluir}
              className="w-full gap-2 text-destructive hover:text-destructive hover:bg-destructive/10"
              title="Remove o registro de abono futuro (não apaga o vale) — use se foi classificado como Abono Futuro por engano"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir (classificado por engano)
            </Button>
          </div>
        </CardContent>
      </Card>

      {abono.status === 'aberto' && (
        <Card>
          <CardHeader><CardTitle className="text-base">Registrar recuperação</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleAddRecuperacao} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Valor recuperado</Label>
                  <Input inputMode="decimal" placeholder="0,00" value={valor} onChange={e => setValor(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Data</Label>
                  <Input type="date" value={data} onChange={e => setData(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Descrição / evidência</Label>
                <Textarea
                  placeholder="Ex.: desconto no boleto nº..., compensado no vale..."
                  value={descricao}
                  onChange={e => setDescricao(e.target.value)}
                  rows={2}
                />
              </div>
              <Button type="submit" disabled={salvando} className="w-full">
                {salvando ? 'Salvando...' : 'Registrar recuperação'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        <h2 className="font-semibold">Histórico de recuperações</h2>
        <Separator />
        {recuperacoes.length === 0
          ? <p className="text-sm text-muted-foreground">Nenhuma recuperação registrada ainda.</p>
          : (
            <ul className="space-y-2">
              {recuperacoes.map(r => (
                <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg border p-3 text-sm">
                  <div>
                    <div className="font-semibold">
                      {formatCurrency(r.valor)} <span className="text-muted-foreground font-normal">em {formatDate(r.data)}</span>
                    </div>
                    {r.descricao && <div className="text-muted-foreground mt-0.5">{r.descricao}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoverRecuperacao(r.id)}
                    title="Remover"
                    className="text-muted-foreground/60 hover:text-destructive shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </div>
    </div>
  )
}
