import { useEffect, useState } from 'react'
import { Building2, Trash2, Plus, Info, Eraser, AlertTriangle } from 'lucide-react'
import { fetchUnidades, addUnidade, removeUnidade, apagarDadosUnidade } from '@/lib/db'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogTrigger, DialogContent } from '@/components/ui/dialog'

interface ApagarDadosDialogProps {
  nome: string
}

// Apaga vales/tratativas/abonos futuros/ND/colaboradores/freteiros dessa
// unidade, pra poder reimportar do zero (ex.: dados importados antes do nome
// da unidade ser padronizado). Sem volta — por isso pede o nome digitado
// igualzinho antes de liberar o botão, em vez de um simples "tem certeza?".
function ApagarDadosDialog({ nome }: ApagarDadosDialogProps) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [confirmacao, setConfirmacao] = useState('')
  const [apagando, setApagando] = useState(false)

  async function handleApagar() {
    setApagando(true)
    try {
      const r = await apagarDadosUnidade(nome)
      setOpen(false)
      setConfirmacao('')
      toast({
        title: 'Dados apagados',
        description: `${r.vales} vale(s), ${r.tratativas} tratativa(s), ${r.abonosFuturos} abono(s) futuro(s), ${r.notasDebito} ND, ${r.colaboradores} colaborador(es) e ${r.freteiros} freteiro(s) apagados de "${nome}". Já pode reimportar.`,
      })
    } finally {
      setApagando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={o => { setOpen(o); if (!o) setConfirmacao('') }}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" className="h-7 w-7" title="Apagar dados importados dessa unidade">
          <Eraser className="h-3.5 w-3.5 text-destructive" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <div className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            <h3 className="text-base font-semibold">Apagar dados de "{nome}"</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Isso apaga PERMANENTEMENTE todos os vales, tratativas, abonos futuros, notas de débito, colaboradores e freteiros gravados nessa unidade — sem volta. A unidade continua cadastrada (pode reimportar depois). O prazo configurado não é afetado.
          </p>
          <div className="space-y-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-300">
              Pra confirmar, digite o nome da unidade: <span className="font-mono">{nome}</span>
            </label>
            <Input value={confirmacao} onChange={e => setConfirmacao(e.target.value)} className="h-9" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button variant="destructive" disabled={confirmacao !== nome || apagando} onClick={handleApagar}>
              {apagando ? 'Apagando...' : 'Apagar tudo'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// Registro padronizado de unidades — nome oficial escolhido aqui pelo admin,
// usado depois como fonte única em Usuários, Prazos e no seletor de unidade
// na importação de vales/colaboradores (ver comentário em schema.ts no
// backend: o nome vindo do Ginfo não bate com o do Promax, então confiar na
// planilha duplicava a mesma unidade por grafia diferente).
export function UnidadesCadastro() {
  const { toast } = useToast()
  const [unidades, setUnidades] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const [novaUnidade, setNovaUnidade] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    setLoading(true)
    setUnidades(await fetchUnidades())
    setLoading(false)
  }

  useEffect(() => { carregar() }, [])

  async function handleAdicionar(e: React.FormEvent) {
    e.preventDefault()
    const nome = novaUnidade.trim()
    if (!nome) {
      toast({ title: 'Informe o nome da unidade', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      await addUnidade(nome)
      setNovaUnidade('')
      await carregar()
      toast({ title: 'Unidade cadastrada' })
    } finally {
      setSalvando(false)
    }
  }

  async function handleRemover(nome: string) {
    if (!confirm(`Remover a unidade "${nome}"? Usuários, prazos e dados já importados vinculados a ela não são apagados.`)) return
    await removeUnidade(nome)
    await carregar()
    toast({ title: 'Unidade removida' })
  }

  return (
    <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-r from-[hsl(222,45%,20%)] to-[hsl(222,35%,30%)] dark:from-[hsl(224,28%,14%)] dark:to-[hsl(224,22%,20%)]">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-white/70" />
          <h3 className="text-base font-semibold text-white">Cadastro de Unidades</h3>
        </div>
      </div>

      <div className="p-6 space-y-4">
        <div className="flex items-start gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50/50 dark:bg-gray-700/30 rounded-lg p-3 border border-gray-200/30 dark:border-gray-700/30">
          <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-500" />
          Nome padrão da unidade — usado em Usuários, Prazos e na hora de importar vales/colaboradores (quem importa escolhe a unidade aqui cadastrada, em vez do sistema adivinhar pela planilha).
        </div>

        <form onSubmit={handleAdicionar} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px] space-y-1">
            <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Nome da unidade</label>
            <Input
              placeholder="Ex.: Petrópolis"
              value={novaUnidade}
              onChange={e => setNovaUnidade(e.target.value)}
              className="h-9"
            />
          </div>
          <Button type="submit" disabled={salvando} className="h-9 gap-2">
            <Plus className="h-4 w-4" />
            Cadastrar
          </Button>
        </form>

        <div className="rounded-md border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unidade</TableHead>
                <TableHead className="w-24 text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading
                ? <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground py-6">Carregando...</TableCell></TableRow>
                : unidades.length === 0
                  ? <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground py-6">Nenhuma unidade cadastrada ainda</TableCell></TableRow>
                  : unidades.map(nome => (
                    <TableRow key={nome}>
                      <TableCell className="text-sm">{nome}</TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <ApagarDadosDialog nome={nome} />
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleRemover(nome)} title="Remover unidade (não apaga dados)">
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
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
