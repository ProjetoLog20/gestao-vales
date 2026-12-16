import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { History, ListFilter } from 'lucide-react'
import { fetchAbonosFuturos } from '@/lib/db'
import { ValesSubNav } from '@/components/vales/ValesSubNav'
import { AbonoFuturoTable } from '@/components/vales/AbonoFuturoTable'
import { AbonoFuturoDetailPanel } from '@/components/vales/AbonoFuturoDetailPanel'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toaster'
import type { AbonoFuturoResumo } from '@/types'

// Vales faturados indevidamente pela Ambev (depois que o boleto já saiu —
// não tem mais como tirar de lá, mas também não é descontado do
// colaborador): controle do crédito a recuperar, por mapa, até o saldo
// zerar. Classificação disparada ao escolher "Abono Futuro" na tratativa
// (ver TratativaPanel.tsx) — aqui é o painel pra acompanhar/encerrar.
export function AbonoFuturoPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const verTodos = searchParams.get('status') === 'todos'
  const selectedMapa = searchParams.get('mapa')
  // "mapa" sozinho não identifica um caso — pode coincidir entre unidades
  // diferentes (ver lib/caso-key.ts) — por isso sempre viaja com a unidade.
  const selectedUnidade = searchParams.get('unidade')

  const [data, setData] = useState<AbonoFuturoResumo[]>([])
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    setData(await fetchAbonosFuturos(verTodos ? 'todos' : 'aberto'))
    setLoading(false)
  }

  useEffect(() => { load() }, [verTodos])

  function handleToggleVerTodos() {
    const params = new URLSearchParams(searchParams)
    if (verTodos) params.delete('status'); else params.set('status', 'todos')
    setSearchParams(params, { replace: true })
  }

  function handleSelectMapa(mapa: string | null, unidade?: string) {
    const params = new URLSearchParams(searchParams)
    if (mapa && unidade) { params.set('mapa', mapa); params.set('unidade', unidade) }
    else { params.delete('mapa'); params.delete('unidade') }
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
            Vales cobrados indevidamente que já entraram num boleto da Ambev — não tem mais como tirar de lá, mas também não são descontados do colaborador. O saldo pendente fica aberto até a recuperação (desconto no boleto ou compensação futura) ser confirmada, nunca só por promessa.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 p-3 md:p-4 shadow-xl shadow-gray-200/20 dark:shadow-black/20">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            {data.length} abono{data.length !== 1 ? 's' : ''} futuro{data.length !== 1 ? 's' : ''} {verTodos ? 'no total' : 'em aberto'}
          </span>
          <Button
            onClick={handleToggleVerTodos}
            size="sm"
            variant="outline"
            className="h-8 gap-2 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700/50"
            title={verTodos ? 'Mostrar só os em aberto' : 'Mostrar também os já encerrados'}
          >
            {verTodos ? <ListFilter className="h-3.5 w-3.5" /> : <History className="h-3.5 w-3.5" />}
            {verTodos ? 'Só em aberto' : 'Ver todos (inclui encerrados)'}
          </Button>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className={`${selectedMapa ? 'w-full lg:w-1/2' : 'w-full'} transition-all duration-300`}>
            <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
              <AbonoFuturoTable data={data} loading={loading} selectedMapa={selectedMapa} selectedUnidade={selectedUnidade} onSelectMapa={(mapa, unidade) => handleSelectMapa(mapa, unidade)} />
            </div>
          </div>

          {selectedMapa && selectedUnidade && (
            <div className="w-full lg:w-1/2 lg:sticky lg:top-6 transition-all duration-300">
              <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden lg:max-h-[calc(100vh-200px)] lg:overflow-y-auto p-4">
                <AbonoFuturoDetailPanel mapa={selectedMapa} unidade={selectedUnidade} onClose={() => handleSelectMapa(null)} onUpdated={load} />
              </div>
            </div>
          )}
        </div>
      </div>
      <Toaster />
    </div>
  )
}
