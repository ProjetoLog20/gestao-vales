import { useEffect, useState } from 'react'
import { Trash2, AlertTriangle } from 'lucide-react'
import { fetchUnidades, apagarValesPeriodo } from '@/lib/db'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogTrigger, DialogContent } from '@/components/ui/dialog'

const TODAS = '__todas__'
const PALAVRA_CONFIRMACAO = 'APAGAR'

// Apaga vales (+ tratativas/abonos futuros/ND junto) de um período — pra
// reimportar do zero depois de corrigir algo na planilha ou no sistema sem
// duplicar o que já tinha entrado. Só admin. Não mexe em Colaboradores,
// Freteiros, Unidades nem Prazos — é bem mais restrito que "apagar dados da
// unidade" (ver UnidadesCadastro.tsx), por isso vive aqui, perto da
// importação de vales, não lá.
export function ApagarValesPeriodo() {
  const { toast } = useToast()
  const [unidades, setUnidades] = useState<string[]>([])
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [unidade, setUnidade] = useState(TODAS)
  const [incluirSemData, setIncluirSemData] = useState(false)
  const [open, setOpen] = useState(false)
  const [confirmacao, setConfirmacao] = useState('')
  const [apagando, setApagando] = useState(false)

  useEffect(() => { fetchUnidades().then(setUnidades) }, [])

  const periodoValido = !!dateFrom && !!dateTo && dateFrom <= dateTo

  async function handleApagar() {
    setApagando(true)
    try {
      const r = await apagarValesPeriodo(dateFrom, dateTo, unidade === TODAS ? undefined : unidade, incluirSemData)
      setOpen(false)
      setConfirmacao('')
      toast({
        title: 'Vales apagados',
        description: `${r.vales} vale(s), ${r.tratativas} tratativa(s), ${r.abonosFuturos} abono(s) futuro(s) e ${r.notasDebito} ND apagados do período ${dateFrom} a ${dateTo}${unidade !== TODAS ? ` (${unidade})` : ' (todas as unidades)'}. Já pode reimportar.`,
      })
    } finally {
      setApagando(false)
    }
  }

  return (
    <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
        <div className="flex items-center gap-2">
          <Trash2 className="h-5 w-5 text-white/70" />
          <h3 className="text-base font-semibold text-white">Apagar vales por período</h3>
        </div>
      </div>

      <div className="p-6 space-y-4">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Apaga os vales (e tratativas/abonos futuros/ND junto) com Data dentro do período escolhido — útil pra reimportar uma planilha do zero sem duplicar o que já tinha entrado. Não apaga Colaboradores, Freteiros, Unidades nem Prazos.
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label className="text-xs font-medium text-gray-600 dark:text-gray-300">De</Label>
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-9 w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-gray-600 dark:text-gray-300">Até</Label>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-9 w-40" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-gray-600 dark:text-gray-300">Unidade</Label>
            <Select value={unidade} onValueChange={setUnidade}>
              <SelectTrigger className="h-9 w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas as unidades</SelectItem>
                {unidades.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 h-9">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-blue-600"
              checked={incluirSemData}
              onChange={e => setIncluirSemData(e.target.checked)}
            />
            Incluir vales sem Data preenchida
          </label>

          <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) setConfirmacao('') }}>
            <DialogTrigger asChild>
              <Button variant="destructive" disabled={!periodoValido} className="h-9 gap-2">
                <Trash2 className="h-4 w-4" />
                Apagar período
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <div className="p-6 space-y-4">
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  <h3 className="text-base font-semibold">Apagar vales de {dateFrom} a {dateTo}</h3>
                </div>
                <p className="text-sm text-muted-foreground">
                  Isso apaga PERMANENTEMENTE todos os vales (e tratativas/abonos futuros/ND junto) com Data nesse período, {unidade === TODAS ? 'em TODAS as unidades' : `só na unidade "${unidade}"`}{incluirSemData ? ', incluindo os sem Data preenchida' : ''} — sem volta.
                </p>
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-gray-600 dark:text-gray-300">
                    Pra confirmar, digite <span className="font-mono">{PALAVRA_CONFIRMACAO}</span>
                  </Label>
                  <Input value={confirmacao} onChange={e => setConfirmacao(e.target.value)} className="h-9" />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button variant="destructive" disabled={confirmacao !== PALAVRA_CONFIRMACAO || apagando} onClick={handleApagar}>
                    {apagando ? 'Apagando...' : 'Apagar vales'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </div>
  )
}
