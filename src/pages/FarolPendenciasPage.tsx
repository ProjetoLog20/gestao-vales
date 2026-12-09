import { useEffect, useState } from 'react'
import { fetchValesDesde, fetchFreteiros } from '@/lib/db'
import { abonoAgregado, assinaturaEfetiva } from '@/lib/vale-abono'
import { useUnidadeFiltro } from '@/hooks/useUnidadeFiltro'
import { ValesSubNav } from '@/components/vales/ValesSubNav'
import { FarolPendenciasTable, type FarolLinha } from '@/components/vales/FarolPendenciasTable'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Vale } from '@/types'

// Agrupa por MAPA (mesma unidade de sempre — ver vale-abono.ts) e credita a
// pendência a cada ajudante do mapa (1 ou 2 por mapa). "Falta assinatura" usa
// o valor EFETIVO (não o bruto — mapa Abonado Ambev/Absorvido ou placa de
// freteiro nunca precisa de assinatura, ver assinaturaEfetiva). "Falta
// lançar" é exatamente o que o GinfoBadge mostra como "Pendente" (não
// Lançado nem N/A).
function computarFarol(vales: Vale[], unidade: string | null, placasFreteiro: Set<string>): FarolLinha[] {
  const porMapa = new Map<string, Vale[]>()
  for (const v of vales) {
    if (unidade && v.unidade !== unidade) continue
    const grupo = porMapa.get(v.mapa) ?? []
    grupo.push(v)
    porMapa.set(v.mapa, grupo)
  }

  const porAjudante = new Map<string, { nok: number; ginfoPendente: number }>()
  function marcar(nome: string | null, campo: 'nok' | 'ginfoPendente') {
    if (!nome) return
    const atual = porAjudante.get(nome) ?? { nok: 0, ginfoPendente: 0 }
    atual[campo]++
    porAjudante.set(nome, atual)
  }

  for (const linhas of porMapa.values()) {
    const principal = linhas[0]
    const abono = abonoAgregado(linhas)
    const assinaturaEf = assinaturaEfetiva({
      abono, status: principal.status, assinatura: principal.assinatura ?? 'nok',
      placa: principal.placa, placasFreteiro,
    })
    const ginfoPendente = !principal.lancadoGinfo && abono !== 'total'

    for (const nome of [principal.ajudante1, principal.ajudante2]) {
      if (assinaturaEf === 'nok') marcar(nome, 'nok')
      if (ginfoPendente) marcar(nome, 'ginfoPendente')
    }
  }

  return [...porAjudante.entries()]
    .map(([ajudante, c]) => ({ ajudante, ...c }))
    .sort((a, b) => (b.nok + b.ginfoPendente) - (a.nok + a.ginfoPendente))
}

export function FarolPendenciasPage() {
  const { unidadeEfetiva, unidadeFiltro, setUnidadeFiltro, opcoes, mostrarSeletor } = useUnidadeFiltro()
  const [vales, setVales] = useState<Vale[]>([])
  const [placasFreteiro, setPlacasFreteiro] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([fetchValesDesde(), fetchFreteiros()]).then(([v, freteiros]) => {
      setVales(v)
      setPlacasFreteiro(new Set(freteiros.map(f => f.placa)))
      setLoading(false)
    })
  }, [])

  const linhas = computarFarol(vales, unidadeEfetiva, placasFreteiro)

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
            Quantos mapas cada ajudante ainda tem com assinatura pendente (autorização NOK) e com lançamento pendente no Ginfo.
          </p>
        </div>

        {mostrarSeletor && (
          <div className="flex flex-col gap-1 bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 p-3 md:p-4 shadow-xl shadow-gray-200/20 dark:shadow-black/20 w-fit">
            <label className="text-xs text-gray-500 dark:text-gray-400 font-medium">Unidade</label>
            <Select
              value={unidadeFiltro ?? '__todas__'}
              onValueChange={v => setUnidadeFiltro(v === '__todas__' ? null : v)}
            >
              <SelectTrigger className="h-9 w-56"><SelectValue placeholder="Todas" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__todas__">Todas</SelectItem>
                {opcoes.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="bg-white/60 dark:bg-gray-800/60 backdrop-blur-xl rounded-2xl border border-gray-200/30 dark:border-gray-700/30 shadow-xl shadow-gray-200/20 dark:shadow-black/20 overflow-hidden">
          <FarolPendenciasTable data={linhas} loading={loading} />
        </div>
      </div>
    </div>
  )
}
