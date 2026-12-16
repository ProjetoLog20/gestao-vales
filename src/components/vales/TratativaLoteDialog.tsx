import { useState } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { useAuth } from '@/context/AuthContext'
import { VALE_STATUS_OPTIONS, ASSINATURA_OPTIONS } from '@/lib/constants'
import { aplicarTratativaEmLote } from '@/lib/tratativa-lote'
import type { ValeStatus, Assinatura } from '@/types'

const NAO_ALTERAR = '__nao_alterar__'

// Abono Futuro e Abonado Ambev ficam fora do lote de propósito (pedido
// explícito): Abono Futuro dispara a criação do controle de saldo a
// recuperar (só faz sentido mapa a mapa, com o valor conferido ali mesmo);
// Abonado Ambev só é válido de verdade quando TODAS as linhas do mapa já tem
// Ação TP Reprovado + Ação Ambev Aprovado — é sempre calculado, nunca uma
// escolha manual de fato (ver lib/vale-abono.ts), então forçar isso em
// massa poderia gravar um status que não bate com a realidade do mapa.
const STATUS_OPCOES_LOTE = VALE_STATUS_OPTIONS.filter(o => !(['abono_futuro', 'abonado_ambev', 'parcial_ambev'] as string[]).includes(o.value))
// "N/A" nunca é escolha manual (ver ASSINATURA_OPTIONS em lib/constants.ts)
// — é sempre calculado quando o mapa está travado (ver nota abaixo).
const ASSINATURA_OPCOES_LOTE = ASSINATURA_OPTIONS.filter(o => o.value !== 'na')

interface TratativaLoteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  casos: { mapa: string; unidade: string }[]
  onAplicado: () => void
}

// Painel de tratativa em massa pros mapas marcados no checkbox da tabela
// (mesma seleção usada pra exportar pro Ginfo — ver ValesPage.tsx). Status e
// Assinatura são independentes: dá pra mudar só um dos dois, deixando o
// outro em "Não alterar".
export function TratativaLoteDialog({ open, onOpenChange, casos, onAplicado }: TratativaLoteDialogProps) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [status, setStatus] = useState<string>(NAO_ALTERAR)
  const [assinatura, setAssinatura] = useState<string>(NAO_ALTERAR)
  const [observacao, setObservacao] = useState('')
  const [aplicando, setAplicando] = useState(false)

  const statusEscolhido = status === NAO_ALTERAR ? null : (status as ValeStatus)
  const assinaturaEscolhida = assinatura === NAO_ALTERAR ? null : (assinatura as Assinatura)
  const nadaEscolhido = !statusEscolhido && !assinaturaEscolhida

  function limpar() {
    setStatus(NAO_ALTERAR)
    setAssinatura(NAO_ALTERAR)
    setObservacao('')
  }

  async function handleAplicar() {
    if (nadaEscolhido) return
    setAplicando(true)
    try {
      const resultado = await aplicarTratativaEmLote(casos, statusEscolhido, assinaturaEscolhida, observacao, user?.email ?? null)
      limpar()
      onOpenChange(false)
      onAplicado()
      toast({
        title: 'Tratativa em massa aplicada',
        description: `${resultado.mapasAtualizados.length} mapa${resultado.mapasAtualizados.length !== 1 ? 's' : ''} atualizado${resultado.mapasAtualizados.length !== 1 ? 's' : ''}.`
          + (resultado.mapasAssinaturaIgnorada.length > 0
            ? ` ${resultado.mapasAssinaturaIgnorada.length} ficaram sem a assinatura alterada (já é N/A automático nesses).`
            : ''),
      })
    } finally {
      setAplicando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { limpar(); onOpenChange(false) } }}>
      <DialogContent className="max-w-lg p-6">
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Tratativa em massa</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Aplica em {casos.length} mapa{casos.length !== 1 ? 's' : ''} selecionado{casos.length !== 1 ? 's' : ''}. Deixe em "Não alterar" o que não quiser mexer.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Novo status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NAO_ALTERAR}>Não alterar</SelectItem>
                {STATUS_OPCOES_LOTE.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Nova assinatura</Label>
            <Select value={assinatura} onValueChange={setAssinatura}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NAO_ALTERAR}>Não alterar</SelectItem>
                {ASSINATURA_OPCOES_LOTE.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Mapa Abonado Ambev, Absorvido ou de freteiro cadastrado não muda — assinatura já é N/A automático nesses casos.
            </p>
          </div>

          {statusEscolhido && (
            <div className="space-y-1.5">
              <Label>Observação (vai pro histórico de todos os mapas)</Label>
              <Textarea value={observacao} onChange={e => setObservacao(e.target.value)} rows={3} placeholder="Opcional" />
            </div>
          )}

          <Button onClick={handleAplicar} disabled={nadaEscolhido || aplicando} className="w-full">
            {aplicando ? 'Aplicando...' : `Aplicar em ${casos.length} mapa${casos.length !== 1 ? 's' : ''}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
