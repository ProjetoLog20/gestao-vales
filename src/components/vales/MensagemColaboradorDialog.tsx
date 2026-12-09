import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { MensagemColaborador } from '@/lib/mensagem-colaborador'

interface MensagemColaboradorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mensagens: MensagemColaborador[]
}

// Telinha sobreposta só pra copiar o texto e colar no WhatsApp — não manda
// nada sozinho (o cadastro de colaborador não guarda telefone). Uma mensagem
// por pessoa envolvida no mapa (ver montarMensagensColaborador).
export function MensagemColaboradorDialog({ open, onOpenChange, mensagens }: MensagemColaboradorDialogProps) {
  const [copiado, setCopiado] = useState<number | null>(null)

  async function copiar(i: number, texto: string) {
    await navigator.clipboard.writeText(texto)
    setCopiado(i)
    setTimeout(() => setCopiado(prev => (prev === i ? null : prev)), 2000)
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { setCopiado(null); onOpenChange(false) } }}>
      <DialogContent className="max-w-lg p-6">
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Mensagem pro colaborador</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Copie e cole no WhatsApp. {mensagens.length > 1 ? 'Uma mensagem pra cada envolvido no mapa.' : ''}
            </p>
          </div>

          {mensagens.length === 0
            ? <p className="text-sm text-muted-foreground">Nenhum motorista/ajudante identificado nesse mapa.</p>
            : (
              <div className="space-y-3">
                {mensagens.map((m, i) => (
                  <div key={m.nome + i} className="rounded-md border p-3 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">{m.nome}</p>
                    <p className="text-sm whitespace-pre-wrap">{m.mensagem}</p>
                    <Button size="sm" variant="outline" className="h-7 gap-2" onClick={() => copiar(i, m.mensagem)}>
                      {copiado === i ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiado === i ? 'Copiado' : 'Copiar'}
                    </Button>
                  </div>
                ))}
              </div>
            )
          }
        </div>
      </DialogContent>
    </Dialog>
  )
}
