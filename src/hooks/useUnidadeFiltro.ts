import { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { fetchUnidades } from '@/lib/db'

// Unidade "em foco" pra telas que resumem/agregam por uma unidade só (Farol
// de Pendências, Dashboard) — não dá pra somar ranking/prazo de unidades
// diferentes juntos. Admin sempre escolhe entre TODAS as cadastradas; quem
// tem só 1 unidade liberada usa ela direto, sem precisar escolher nada
// (idêntico ao comportamento de antes da liberação de múltiplas unidades
// por usuário — ver AuthContext/UsuariosPage); quem tem 2+ escolhe entre as
// SUAS (nunca a lista inteira da empresa).
export function useUnidadeFiltro() {
  const { role, unidades } = useAuth()
  const [unidadeFiltro, setUnidadeFiltro] = useState<string | null>(null)
  const [opcoesAdmin, setOpcoesAdmin] = useState<string[]>([])

  useEffect(() => { if (role === 'admin') fetchUnidades().then(setOpcoesAdmin) }, [role])

  const mostrarSeletor = role === 'admin' || unidades.length > 1
  const opcoes = role === 'admin' ? opcoesAdmin : unidades
  const unidadeEfetiva = mostrarSeletor ? unidadeFiltro : (unidades[0] ?? null)

  return { unidadeEfetiva, unidadeFiltro, setUnidadeFiltro, opcoes, mostrarSeletor }
}
