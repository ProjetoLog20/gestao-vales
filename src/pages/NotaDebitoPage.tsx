import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { History, ListFilter } from 'lucide-react'
import { fetchNotasDebito } from '@/lib/db'
import { useUnidadeFiltro } from '@/hooks/useUnidadeFiltro'
import { ValesSubNav } from '@/components/vales/ValesSubNav'
import { NotaDebitoTable } from '@/components/vales/NotaDebitoTable'
import { NotaDebitoDetailPanel } from '@/components/vales/NotaDebitoDetailPanel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Toaster } from '@/components/ui/toaster'
import type { NotaDebitoResumo } from '@/types'

// Fechamento de Nota de Débito por título (boleto) — lista os títulos,
// deixa conferir os mapas que compõem cada um (valor somado só das linhas
// que têm aquele título — uma linha abonada não tem título, já fica fora
// sozinha — pra bater com o boleto físico) e exporta o CSV de importação
// no Ginfo antes de marcar a ND como fechada. Ver NotaDebitoDetailPanel.tsx.
// Mesma regra de "unidade em foco" do Dashboard/Farol (ver
// useUnidadeFiltro.ts): quem tem só 1 unidade liberada nem percebe o
// seletor (já abre escopado nela); admin ou usuário com 2+ unidades só vê
// alguma coisa depois de escolher — nunca tudo misturado por padrão.
export function NotaDebitoPage() {
  const { unidadeEfetiva, unidadeFiltro, setUnidadeFiltro, opcoes, mostrarSeletor } = useUnidadeFiltro()
  const [searchParams, setSearchParams] = useSearchParams()
  const verTodas = searchParams.get('status') === 'todas'
  const selectedTitulo = searchParams.get('titulo')

  const [dataBruta, setDataBruta] = useState<NotaDebitoResumo[]>([])
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    setDataBruta(await fetchNotasDebito())
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const data = unidadeEfetiva ? dataBruta.filter(nd => nd.unidade === unidadeEfetiva) : []
  const visiveis = verTodas ? data : data.filter(nd => nd.status === 'aberta')

  function handleToggleVerTodas() {
    const params = new URLSearchParams(searchParams)
    if (verTodas) params.delete('status'); else params.set('status', 'todas')
    setSearchParams(params, { replace: true })
  }

  function handleSelectTitulo(titulo: string | null) {
    const params = new URLSearchParams(searchParams)
    if (titulo) params.set('titulo', titulo); else params.delete('titulo')
    setSearchParams(params, { replace: true })
  }

  return (
    <div className="p-4 md:p-6 relative">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-gray-200/20 dark:bg-white/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 space-y-6">
        <ValesSubNav />

        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 p-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Cada título (boleto) da Ambev agrupa vários mapas — pra enviar o boleto pra pagamento é preciso fechar uma Nota de Débito com os vales que o compõem. Abra um título pra conferir se o valor bate com o boleto físico, exportar o CSV de importação no Ginfo e marcar a ND como fechada.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 p-3 md:p-4 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
          <div className="flex flex-wrap items-center gap-3">
            {mostrarSeletor && (
              <Select
                value={unidadeFiltro ?? '__nenhuma__'}
                onValueChange={v => setUnidadeFiltro(v === '__nenhuma__' ? null : v)}
              >
                <SelectTrigger className="h-9 w-56"><SelectValue placeholder="Selecione uma unidade" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__nenhuma__">Selecione uma unidade</SelectItem>
                  {opcoes.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {unidadeEfetiva && (
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {visiveis.length} título{visiveis.length !== 1 ? 's' : ''} {verTodas ? 'no total' : 'com ND aberta'}
              </span>
            )}
          </div>
          {unidadeEfetiva && (
            <Button
              onClick={handleToggleVerTodas}
              size="sm"
              variant="outline"
              className="h-8 gap-2 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700/50"
              title={verTodas ? 'Mostrar só as ND em aberto' : 'Mostrar também as já fechadas'}
            >
              {verTodas ? <ListFilter className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
              {verTodas ? 'Só em aberto' : 'Ver todas (inclui fechadas)'}
            </Button>
          )}
        </div>

        {!unidadeEfetiva ? (
          <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 p-8 text-center">
            <p className="text-sm text-gray-400 dark:text-gray-500">Selecione uma unidade acima pra ver as Notas de Débito.</p>
          </div>
        ) : (
          <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
            <NotaDebitoTable data={visiveis} loading={loading} selectedTitulo={selectedTitulo} onSelectTitulo={titulo => handleSelectTitulo(titulo)} />
          </div>
        )}
      </div>

      <Dialog open={!!selectedTitulo} onOpenChange={open => { if (!open) handleSelectTitulo(null) }}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          {selectedTitulo && <NotaDebitoDetailPanel titulo={selectedTitulo} onUpdated={load} />}
        </DialogContent>
      </Dialog>

      <Toaster />
    </div>
  )
}
