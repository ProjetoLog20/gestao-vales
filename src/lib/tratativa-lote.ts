import { fetchMapaGroup, fetchFreteiros, registrarTratativa, registrarAssinatura } from './db'
import { abonoAgregado, assinaturaEhForcadaNA } from './vale-abono'
import type { ValeStatus, Assinatura } from '@/types'

export interface TratativaLoteResultado {
  mapasAtualizados: string[]
  // Mapa já trava a assinatura em N/A automático (Abonado Ambev/Absorvido ou
  // placa de freteiro — ver assinaturaEhForcadaNA em lib/vale-abono.ts) — a
  // nova assinatura escolhida no lote não se aplica a esses, mesma trava que
  // já existe mapa a mapa na tratativa (TratativaPanel.tsx).
  mapasAssinaturaIgnorada: string[]
}

// Aplica status e/ou assinatura numa lista de mapas de uma vez (ver
// ValesPage.tsx — mesma seleção por checkbox usada pra exportar pro Ginfo).
// Reusa as rotas de mapa único (registrarTratativa/registrarAssinatura) uma
// a uma, igual exportarValesParaGinfo já faz em lib/ginfo-export.ts — nada
// de rota de lote nova no backend. `statusNovo`/`assinatura` nulos = "não
// alterar" esse campo.
export async function aplicarTratativaEmLote(
  casos: { mapa: string; unidade: string }[],
  statusNovo: ValeStatus | null,
  assinatura: Assinatura | null,
  observacao: string,
  usuarioEmail: string | null,
): Promise<TratativaLoteResultado> {
  const freteiros = await fetchFreteiros()
  const placasFreteiro = new Set(freteiros.map(f => f.placa))

  const mapasAtualizados: string[] = []
  const mapasAssinaturaIgnorada: string[] = []

  for (const { mapa, unidade } of casos) {
    const linhas = await fetchMapaGroup(mapa, unidade)
    if (linhas.length === 0) continue
    const principal = linhas[0]

    if (statusNovo) {
      await registrarTratativa(mapa, unidade, statusNovo, observacao, usuarioEmail)
    }

    if (assinatura) {
      const abono = abonoAgregado(linhas)
      const forcadaNA = assinaturaEhForcadaNA({ abono, status: principal.status, placa: principal.placa, placasFreteiro })
      if (forcadaNA) mapasAssinaturaIgnorada.push(mapa)
      else await registrarAssinatura(mapa, unidade, assinatura)
    }

    mapasAtualizados.push(mapa)
  }

  return { mapasAtualizados, mapasAssinaturaIgnorada }
}
