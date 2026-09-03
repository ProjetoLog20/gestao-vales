import { useCallback, useEffect, useState } from 'react'
import { fetchColaboradores } from '@/lib/db'
import { PAGE_SIZE } from '@/lib/constants'
import type { Colaborador, ColaboradoresFilter } from '@/types'

function matches(c: Colaborador, f: ColaboradoresFilter): boolean {
  if (f.busca) {
    const q = f.busca.toLowerCase()
    const alvo = `${c.matricula} ${c.nome} ${c.promax}`.toLowerCase()
    if (!alvo.includes(q)) return false
  }
  if (f.filial && c.filial !== f.filial) return false
  if (f.funcao && c.funcao !== f.funcao) return false
  if (f.status && c.status !== f.status) return false
  return true
}

export function useColaboradores(filters: ColaboradoresFilter, page: number) {
  const [data, setData] = useState<Colaborador[]>([])
  const [all, setAll] = useState<Colaborador[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const todos = await fetchColaboradores()
      setAll(todos)
      const filtrados = todos.filter(c => matches(c, filters))
      setTotal(filtrados.length)
      setData(filtrados.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE))
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }, [filters, page])

  useEffect(() => { fetch() }, [fetch])

  return { data, all, total, loading, error, refetch: fetch }
}
