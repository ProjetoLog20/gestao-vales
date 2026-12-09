import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { fetchNotaDebitoDetalhe, fecharNotaDebito, reabrirNotaDebito } from '@/lib/db'
import { exportarNotaDebitoCsv } from '@/lib/nd-export'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { cn, formatCurrency, formatDate, hojeISO } from '@/lib/utils'
import type { NotaDebitoResumo, NotaDebitoMapa } from '@/types'

interface NotaDebitoDetailPanelProps {
  titulo: string
  onUpdated?: () => void
}

// Fica dentro de um Dialog (ver NotaDebitoPage.tsx) — o próprio Dialog já dá
// o botão de fechar e o Escape, por isso esse componente não tem X próprio.
export function NotaDebitoDetailPanel({ titulo, onUpdated }: NotaDebitoDetailPanelProps) {
  const { user } = useAuth()
  const { toast } = useToast()

  const [notaDebito, setNotaDebito] = useState<NotaDebitoResumo | null>(null)
  const [mapas, setMapas] = useState<NotaDebitoMapa[]>([])
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)

  async function load() {
    setLoading(true)
    const res = await fetchNotaDebitoDetalhe(titulo)
    setNotaDebito(res?.notaDebito ?? null)
    setMapas(res?.mapas ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [titulo])

  function handleExportar() {
    exportarNotaDebitoCsv(mapas)
    toast({ title: 'CSV exportado', description: `VALES_ND.csv gerado com ${mapas.length} mapa${mapas.length !== 1 ? 's' : ''}.` })
  }

  async function handleFechar() {
    setSalvando(true)
    try {
      await fecharNotaDebito(titulo, user?.email ?? null)
      await load()
      onUpdated?.()
      toast({ title: 'ND fechada' })
    } finally {
      setSalvando(false)
    }
  }

  async function handleReabrir() {
    setSalvando(true)
    try {
      await reabrirNotaDebito(titulo, user?.email ?? null)
      await load()
      onUpdated?.()
      toast({ title: 'ND reaberta' })
    } finally {
      setSalvando(false)
    }
  }

  if (loading) {
    return <div className="p-6 space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-4 w-full" />)}</div>
  }

  if (!notaDebito) {
    return <p className="p-6 text-sm text-muted-foreground">Esse título não tem vales.</p>
  }

  const vencida = notaDebito.status === 'aberta' && !!notaDebito.vencimento && notaDebito.vencimento < hojeISO()

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-mono">Título {titulo}</CardTitle>
            <span className={cn(
              'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
              notaDebito.status === 'aberta'
                ? 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-900'
                : 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900',
            )}>
              {notaDebito.status === 'aberta' ? 'Aberta' : 'Fechada'}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between text-base font-semibold">
            <span>Valor total do boleto</span>
            <span>{formatCurrency(notaDebito.valorTotal)}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {notaDebito.quantidadeMapas} mapa{notaDebito.quantidadeMapas !== 1 ? 's' : ''} — confira se bate com o boleto físico antes de fechar.
          </p>

          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Vencimento</span>
            <span className={cn('font-medium', vencida && 'text-red-600 dark:text-red-400')}>
              {notaDebito.vencimento ? formatDate(notaDebito.vencimento) : '—'}
              {vencida && ' (vencida)'}
            </span>
          </div>

          <div className="mt-4 flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExportar} className="flex-1 gap-2">
              <Download className="h-3.5 w-3.5" /> Exportar CSV
            </Button>
            {notaDebito.status === 'aberta'
              ? <Button size="sm" onClick={handleFechar} disabled={salvando} className="flex-1">Marcar ND fechada</Button>
              : <Button variant="outline" size="sm" onClick={handleReabrir} disabled={salvando} className="flex-1">Reabrir ND</Button>
            }
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="font-semibold">Mapas deste título</h2>
        <Separator />
        <div className="rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mapa</TableHead>
                <TableHead>Vale</TableHead>
                <TableHead>Placa</TableHead>
                <TableHead className="max-w-[160px]">Motorista</TableHead>
                <TableHead>Data</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mapas.map(m => (
                <TableRow key={m.mapa}>
                  <TableCell className="font-mono text-xs">{m.mapa}</TableCell>
                  <TableCell className="font-mono text-xs">{m.vale}</TableCell>
                  <TableCell className="font-mono text-xs">{m.placa}</TableCell>
                  <TableCell className="max-w-[160px] truncate">{m.motorista}</TableCell>
                  <TableCell>{formatDate(m.data)}</TableCell>
                  <TableCell className="text-right">{formatCurrency(m.valorTotal)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
