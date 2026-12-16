import * as XLSX from 'xlsx'
import { fetchMapaGroup, fetchFreteiros, marcarGinfo } from './db'
import { linhaAbonada, abonoAgregado, statusEfetivo } from './vale-abono'
import { formatDate, hojeISO } from './utils'
import type { Vale } from '@/types'

// Cabeçalho exato do modelo de importação em massa do Ginfo
// ("modelo_vales_ambev.xlsx", aba "VALES") — não tem coluna de nº do Vale
// (só Mapa, que é a chave estável de verdade — ver types/index.ts).
const GINFO_HEADERS = [
  'Cód. Motorista', 'Motorista', 'Cód. Ajudante', 'Ajudante', 'Cód. Ajudante', 'Ajudante',
  'Mapa', 'Emissão Vale', 'Item', 'UN.', 'Qtde Saída', 'Avulsa', 'Qtde Retorno', 'Avulsa',
  'Qtde Diferença', 'Avulsa', 'Valor', 'OBSERVAÇÃO',
]

export interface GinfoExportResultado {
  mapasExportados: string[]
  // Abonado Ambev (manual ou calculado — 100% das linhas abonadas pela
  // Ação TP/Ação Ambev) nunca precisa ir pro Ginfo: não existe nada a
  // cobrar, nem do colaborador nem da transportadora. Único caso ignorado
  // de propósito — "Absorvido" e "Abono Futuro" PRECISAM ser lançados (a
  // transportadora lança o valor cheio e só depois faz o abono dentro do
  // próprio Ginfo, pra poder fechar a Nota de Débito do boleto), então
  // ficam selecionáveis normalmente — quem decide se exporta ou não é a
  // pessoa, desmarcando a linha.
  mapasIgnoradosAbonado: string[]
  // Freteiro lança no Ginfo de um jeito diferente (não tem matrícula/código
  // de colaborador pra casar) — fica de fora da exportação em massa; marcar
  // como lançado é manual, direto na tratativa (ver TratativaPanel.tsx).
  mapasIgnoradosFreteiro: string[]
}

type ResultadoLinha =
  | { linha: (string | number)[] }
  | { motivo: 'abonado_ambev' | 'freteiro' }

// Monta 1 linha do arquivo a partir das linhas (itens) de um mapa. O
// formato do Ginfo só tem campo pra 1 item por linha — quando o mapa tem
// mais de um item ainda cobrado, soma as quantidades e usa "DIVERSOS" no
// Item; o detalhe produto a produto (quantidade + produto, ex. "24 GFA
// VIDRO 1L...") vai inteiro, numa linha só de texto (sem quebra de linha),
// no OBSERVAÇÃO — é o único jeito de não perder essa informação nesse
// formato.
//
// `UN.` fica sempre em branco: a planilha de origem da Ambev traz "Item
// Tipo" (Produto Acabado / Ativo de Giro — uma CATEGORIA), não uma unidade
// de medida tipo "Dz"/"Un" como o Ginfo espera — não tem de onde tirar isso
// automaticamente. Editar na planilha gerada antes de importar no Ginfo, se
// precisar.
function construirLinhaExportacao(linhas: Vale[], placasFreteiro: Set<string>): ResultadoLinha {
  const principal = linhas[0]
  const abono = abonoAgregado(linhas)
  // statusEfetivo (ver lib/vale-abono.ts) cobre os dois jeitos de um mapa
  // virar "Abonado Ambev": escolhido manual na tratativa OU 100% das linhas
  // abonadas pela Ação TP/Ação Ambev — mesma conta que StatusBadge/filtro já
  // usam, pra não divergir do que a tela mostra.
  if (statusEfetivo(abono, principal.status) === 'abonado_ambev') return { motivo: 'abonado_ambev' }
  if (placasFreteiro.has(principal.placa)) return { motivo: 'freteiro' }

  const cobradas = linhas.filter(l => !linhaAbonada(l))
  const valor = cobradas.reduce((soma, l) => soma + l.valor, 0)
  const qtdeSaida = cobradas.reduce((soma, l) => soma + l.qtdeSaida, 0)
  const qtdeRetorno = cobradas.reduce((soma, l) => soma + l.qtdeRetorno, 0)
  const qtdeDiferenca = qtdeSaida - qtdeRetorno

  const item = cobradas.length === 1 ? cobradas[0].item : 'DIVERSOS'
  // Observação manual (ver TratativaPanel.tsx) substitui a gerada
  // automaticamente a partir da quantidade de cada produto, se preenchida.
  const observacao = principal.observacaoManual || cobradas
    .map(l => `${l.qtdeSaida - l.qtdeRetorno} ${l.item}`)
    .join(' / ')

  return {
    linha: [
      principal.codMotorista ?? '',
      principal.motorista,
      principal.codAjudante1 ?? '',
      principal.ajudante1 ?? '',
      principal.codAjudante2 ?? '',
      principal.ajudante2 ?? '',
      principal.mapa,
      formatDate(principal.emissaoVale),
      item,
      '', // UN. — ver comentário acima
      qtdeSaida,
      '', // Avulsa
      qtdeRetorno,
      '', // Avulsa
      qtdeDiferenca,
      '', // Avulsa
      valor,
      observacao,
    ],
  }
}

// Gera o .xlsx no formato de importação em massa do Ginfo pros mapas
// selecionados e já baixa o arquivo. Marca os mapas realmente exportados
// como "lançado no Ginfo" (ver marcarGinfo em lib/db.ts) — é esse clique
// que dispara a marcação; não existe uma confirmação manual separada depois
// (mas dá pra corrigir à mão na tratativa, se precisar).
export async function exportarValesParaGinfo(casos: { mapa: string; unidade: string }[]): Promise<GinfoExportResultado> {
  const freteiros = await fetchFreteiros()
  const placasFreteiro = new Set(freteiros.map(f => f.placa))

  const linhas: (string | number)[][] = [GINFO_HEADERS]
  const mapasExportados: { mapa: string; unidade: string }[] = []
  const mapasIgnoradosAbonado: string[] = []
  const mapasIgnoradosFreteiro: string[] = []

  for (const caso of casos) {
    const itens = await fetchMapaGroup(caso.mapa, caso.unidade)
    if (itens.length === 0) { mapasIgnoradosAbonado.push(caso.mapa); continue }

    const resultado = construirLinhaExportacao(itens, placasFreteiro)
    if ('motivo' in resultado) {
      (resultado.motivo === 'freteiro' ? mapasIgnoradosFreteiro : mapasIgnoradosAbonado).push(caso.mapa)
      continue
    }
    linhas.push(resultado.linha)
    mapasExportados.push(caso)
  }

  if (mapasExportados.length > 0) {
    const ws = XLSX.utils.aoa_to_sheet(linhas)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'VALES')
    XLSX.writeFile(wb, `ginfo_vales_${hojeISO()}.xlsx`)

    await Promise.all(mapasExportados.map(caso => marcarGinfo(caso.mapa, caso.unidade, true)))
  }

  return { mapasExportados: mapasExportados.map(c => c.mapa), mapasIgnoradosAbonado, mapasIgnoradosFreteiro }
}
