import * as XLSX from 'xlsx'
import { VALE_COL, COLABORADOR_COL } from './constants'
import { excelSerialToISO } from './utils'

export interface ParsedVale {
  vale: string
  unidade: string
  data: string | null
  emissaoVale: string | null
  mapa: string
  placa: string
  motorista: string
  codMotorista: string | null
  ajudante1: string | null
  codAjudante1: string | null
  ajudante2: string | null
  codAjudante2: string | null
  valor: number
  itemTipo: string
  qtdeSaida: number
  qtdeRetorno: number
  item: string
  acaoTransportadora: string
  acao1Nivel: string
  // Justificativa escrita quando reprova no Promax — a da transportadora
  // (TP) é a que ela mesma registra ao reprovar; a da Ambev é a dela (ver
  // VALE_COL em constants.ts, mesmo padrão de occurrence do Ajudante).
  justificativaTp: string | null
  justificativaAmbev: string | null
  titulo: string | null
  // Vencimento do boleto (ISO YYYY-MM-DD) — vem direto da Ambev, mesmo valor
  // repetido em toda linha do título (ver Nota de Débito).
  dataVencimento: string | null
}

export interface ParseResult {
  rows: ParsedVale[]
  skipped: number
  fileName: string
}

// Parser de CSV próprio (em vez de XLSX.read pra esse caso) — o parser de
// CSV do SheetJS tenta adivinhar o tipo de cada célula (número/data) sem
// saber que o arquivo é em formato brasileiro, e erra os dois: lê "320,00"
// como 32000 (trata a vírgula decimal como separador de milhar, igual seria
// em "320,00" no padrão americano) e uma data "03/11/2026" vira "3/10/26"
// (interpreta como MM/DD, não DD/MM). Fazendo o split manual, toda célula
// chega como texto puro, exatamente como está no arquivo, e quem interpreta
// o formato é sempre toNum/excelSerialToISO abaixo — que já sabem ler os
// dois formatos (string OU número) e já tratam vírgula decimal corretamente.
function detectarDelimitador(texto: string): string {
  const primeiraLinha = texto.split(/\r?\n/, 1)[0] ?? ''
  const pontoVirgula = (primeiraLinha.match(/;/g) ?? []).length
  const virgula = (primeiraLinha.match(/,/g) ?? []).length
  return pontoVirgula >= virgula ? ';' : ','
}

function parseCsvTexto(textoOriginal: string): string[][] {
  const texto = textoOriginal.charCodeAt(0) === 0xfeff ? textoOriginal.slice(1) : textoOriginal
  const delimitador = detectarDelimitador(texto)
  const linhas: string[][] = []
  let linhaAtual: string[] = []
  let campo = ''
  let dentroDeAspas = false

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (dentroDeAspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++ } else dentroDeAspas = false
      } else {
        campo += c
      }
    } else if (c === '"') {
      dentroDeAspas = true
    } else if (c === delimitador) {
      linhaAtual.push(campo); campo = ''
    } else if (c === '\n') {
      linhaAtual.push(campo); linhas.push(linhaAtual); linhaAtual = []; campo = ''
    } else if (c !== '\r') {
      campo += c
    }
  }
  if (campo.length > 0 || linhaAtual.length > 0) { linhaAtual.push(campo); linhas.push(linhaAtual) }

  return linhas
}

// `file.text()` sempre decodifica como UTF-8 — mas o Ginfo/Promax às vezes
// exporta CSV em Windows-1252 (ANSI, acentuado de 1 byte só), o encoding de
// planilha mais comum no Brasil. UTF-8 lendo um arquivo Windows-1252 não dá
// erro nenhum: só troca cada acento por um "�" (replacement character),
// silenciosamente — por isso decodifica os bytes crus manualmente e tenta
// UTF-8 primeiro (`fatal: true` força erro se não for UTF-8 válido de
// verdade), caindo pra Windows-1252 só se isso falhar.
async function decodificarTexto(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

async function readRows(file: File): Promise<unknown[][]> {
  const isCsv = file.name.toLowerCase().endsWith('.csv')
  if (isCsv) return parseCsvTexto(await decodificarTexto(file))

  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }) as unknown[][]
}

function toStr(v: unknown): string {
  return String(v ?? '').trim()
}

function toNum(v: unknown): number {
  if (typeof v === 'number') return v
  const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.'))
  return isNaN(n) ? 0 : n
}

// Compara cabeçalhos mantendo só letras/números/espaço, em maiúsculas.
// Isso torna a comparação resistente tanto a acentos normais (Veículo)
// quanto ao encoding corrompido que esse sistema legado grava nos
// CABEÇALHOS do arquivo (ex.: "Veículo" sai como "VeÝculo", "Ação" como
// "AþÒo") — em ambos os casos o caractere estranho é descartado e sobra o
// mesmo esqueleto ASCII ("VECULO"), então o match funciona sem precisar
// adivinhar qual é a codificação de origem.
// Importante: essa corrupção aparece só nos cabeçalhos dessa planilha — os
// valores das células (motorista, ação, título…) já vêm em UTF-8 correto,
// por isso NÃO aplicamos esse tratamento a eles (ver toStr acima).
function normalizeHeader(s: unknown): string {
  return toStr(s)
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

type ColSpec = { header: string; occurrence?: number }

function resolveColumns<T extends Record<string, ColSpec>>(
  headerRow: unknown[],
  colSpecs: T,
): Record<keyof T, number> {
  const normalized = headerRow.map(normalizeHeader)
  const resolved = {} as Record<keyof T, number>
  const missing: string[] = []

  for (const key in colSpecs) {
    const { header, occurrence = 0 } = colSpecs[key]
    const target = normalizeHeader(header)
    let seen = 0
    let idx = -1
    for (let i = 0; i < normalized.length; i++) {
      if (normalized[i] === target) {
        if (seen === occurrence) { idx = i; break }
        seen++
      }
    }
    if (idx === -1) missing.push(header)
    else resolved[key] = idx
  }

  if (missing.length > 0) {
    throw new Error(`Coluna(s) não encontrada(s) no arquivo: ${[...new Set(missing)].join(', ')}`)
  }
  return resolved
}

export async function parseValesFile(file: File): Promise<ParseResult> {
  const raw = await readRows(file)
  if (raw.length === 0) return { rows: [], skipped: 0, fileName: file.name }

  const C = resolveColumns(raw[0], VALE_COL)

  const rows: ParsedVale[] = []
  let skipped = 0

  for (let i = 1; i < raw.length; i++) {
    const r = raw[i]
    if (!r || r.every(c => toStr(c) === '')) continue // linha em branco

    const vale = toStr(r[C.VALE])
    if (!vale) { skipped++; continue }

    rows.push({
      vale,
      unidade:             toStr(r[C.UNIDADE]),
      data:                excelSerialToISO(r[C.DATA]),
      emissaoVale:         excelSerialToISO(r[C.EMISSAO_VALE]),
      mapa:                toStr(r[C.MAPA]),
      placa:               toStr(r[C.PLACA]).toUpperCase(),
      // Nome de motorista/ajudante sempre em caixa alta, mesmo que a
      // planilha da Ambev venha em caixa baixa/mista — padroniza a exibição
      // e a busca (ver ValesFilters) independente de como cada exportação
      // grava o nome.
      motorista:           toStr(r[C.MOTORISTA]).toUpperCase(),
      // Cód. Motorista/Ajudante é o mesmo código da coluna PROMAX do cadastro
      // de colaboradores (Ginfo) — ver Colaborador em types/index.ts. Guardado
      // pra bater com o cadastro oficial quando os vales tratados forem
      // exportados de volta pro Ginfo, e pra alimentar o seletor de correção
      // de motorista/ajudante na tela de Gestão de Vales.
      codMotorista:        toStr(r[C.COD_MOTORISTA]) || null,
      ajudante1:           toStr(r[C.AJUDANTE_1]).toUpperCase() || null,
      codAjudante1:        toStr(r[C.COD_AJUDANTE_1]) || null,
      ajudante2:           toStr(r[C.AJUDANTE_2]).toUpperCase() || null,
      codAjudante2:        toStr(r[C.COD_AJUDANTE_2]) || null,
      valor:               toNum(r[C.VALOR]),
      itemTipo:            toStr(r[C.ITEM_TIPO]),
      qtdeSaida:           toNum(r[C.QTDE_SAIDA]),
      qtdeRetorno:         toNum(r[C.QTDE_RETORNO]),
      item:                toStr(r[C.ITEM]),
      acaoTransportadora:  toStr(r[C.ACAO_TRANSPORTADORA]),
      acao1Nivel:          toStr(r[C.ACAO_1_NIVEL]),
      justificativaTp:     toStr(r[C.JUSTIFICATIVA_TP]) || null,
      justificativaAmbev:  toStr(r[C.JUSTIFICATIVA_AMBEV]) || null,
      titulo:              toStr(r[C.TITULO]) || null,
      dataVencimento:      excelSerialToISO(r[C.DATA_VENCIMENTO]),
    })
  }

  return { rows, skipped, fileName: file.name }
}

// ── Planilha de colaboradores (cadastro/roster do Promax) ──────────────────
// Só extrai as 6 colunas que a base guarda (ver Colaborador em types/index.ts)
// — o resto da planilha (se tiver mais colunas) é ignorado.

export interface ParsedColaborador {
  matricula: string
  status: string
  promax: string
  nome: string
  filial: string
  funcao: string
}

export interface ParseColaboradoresResult {
  rows: ParsedColaborador[]
  skipped: number
  fileName: string
}

export async function parseColaboradoresFile(file: File): Promise<ParseColaboradoresResult> {
  const raw = await readRows(file)
  if (raw.length === 0) return { rows: [], skipped: 0, fileName: file.name }

  const C = resolveColumns(raw[0], COLABORADOR_COL)

  const rows: ParsedColaborador[] = []
  let skipped = 0

  for (let i = 1; i < raw.length; i++) {
    const r = raw[i]
    if (!r || r.every(c => toStr(c) === '')) continue // linha em branco

    const matricula = toStr(r[C.MATR])
    if (!matricula) { skipped++; continue }

    rows.push({
      matricula,
      status:  toStr(r[C.STATUS]),
      promax:  toStr(r[C.PROMAX]),
      nome:    toStr(r[C.COLABORADOR]),
      filial:  toStr(r[C.FILIAL]),
      funcao:  toStr(r[C.FUNCAO]),
    })
  }

  return { rows, skipped, fileName: file.name }
}
