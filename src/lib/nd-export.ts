import type { NotaDebitoMapa } from '@/types'

// CSV pra importar o fechamento da ND no Ginfo — estrutura simples (MAPA e
// VALOR), sempre 1 linha por mapa: o Ginfo dá erro se um mapa aparecer
// duplicado, então nunca soma aqui — os valores já vêm agregados por mapa
// desde o backend (ver GET /api/notas-debito/:titulo).
//
// Delimitador ";" e decimal com vírgula (padrão de planilha pt-BR) — não
// temos um arquivo-modelo real do Ginfo pra essa importação específica
// (diferente do modelo_vales_ambev.xlsx, que inspecionamos) — ajustar aqui
// se o Ginfo rejeitar esse formato na prática.
function formatarValorCsv(valor: number): string {
  return valor.toFixed(2).replace('.', ',')
}

export function exportarNotaDebitoCsv(mapas: NotaDebitoMapa[]): void {
  const linhas = ['MAPA;VALOR', ...mapas.map(m => `${m.mapa};${formatarValorCsv(m.valorTotal)}`)]
  // BOM no início ajuda o Excel a abrir certo com acentuação/UTF-8.
  const blob = new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'VALES_ND.csv'
  a.click()
  URL.revokeObjectURL(url)
}
