// "mapa" sozinho não identifica um caso — o número vem do Ambev/Promax e
// pode se repetir em unidades diferentes (ex.: Camaçari e Beltrão com o
// mesmo mapa, ver server/src/routes/vales.ts). A chave real é o par
// (mapa, unidade) — usado pra chavear o Set de seleção em massa da tabela
// de Vales (ver ValesPage.tsx/ValesTable.tsx), já que Set só aceita valor
// primitivo.
export function chaveCaso(mapa: string, unidade: string): string {
  return `${mapa}::${unidade}`
}

export function partesChaveCaso(chave: string): { mapa: string; unidade: string } {
  const i = chave.indexOf('::')
  return { mapa: chave.slice(0, i), unidade: chave.slice(i + 2) }
}
