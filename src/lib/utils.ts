import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(value: number | null | undefined): string {
  if (value == null) return '—'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const [year, month, day] = dateStr.split('-')
  return `${day}/${month}/${year}`
}

// Soma dias corridos a uma data ISO (YYYY-MM-DD) sem passar por Date "solto"
// (evita o clássico bug de fuso horário virando o dia errado). Usado pro
// cálculo de prazo — ver lib/prazo.ts.
export function addDiasISO(dataISO: string, dias: number): string {
  const [y, m, d] = dataISO.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  date.setUTCDate(date.getUTCDate() + dias)
  return date.toISOString().split('T')[0]
}

// Diferença em dias corridos entre duas datas ISO (b - a). Positivo = b no
// futuro em relação a a.
export function diffDiasISO(aISO: string, bISO: string): number {
  const [ay, am, ad] = aISO.split('-').map(Number)
  const [by, bm, bd] = bISO.split('-').map(Number)
  const a = Date.UTC(ay, am - 1, ad)
  const b = Date.UTC(by, bm - 1, bd)
  return Math.round((b - a) / 86400000)
}

// Data de hoje no fuso local, em ISO (YYYY-MM-DD) — não usa toISOString()
// direto porque isso converte pra UTC e pode "voltar" um dia dependendo da
// hora/fuso.
export function hojeISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Primeiro dia do mês corrente, em ISO — usado como início padrão do período
// quando alguém abre o histórico completo de vales (ver ValesPage.tsx):
// geralmente é isso que se quer ver ao fechar o mês, e evita que "ver
// histórico" vire uma busca sem limite nenhum de período.
export function primeiroDiaMesISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

// Dia da semana (0 = domingo ... 6 = sábado) de uma data ISO, sem passar por
// Date "solto" (mesmo motivo de addDiasISO — evita o bug de fuso horário
// virando o dia errado).
export function diaDaSemanaISO(dataISO: string): number {
  const [y, m, d] = dataISO.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function excelSerialToISO(serial: unknown): string | null {
  if (!serial) return null

  // Se já for Date (SheetJS parseou com cellDates)
  if (serial instanceof Date) {
    return serial.toISOString().split('T')[0]
  }

  // Se for string de data (DD/MM/YYYY ou YYYY-MM-DD)
  if (typeof serial === 'string') {
    const br = serial.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
    if (br) return `${br[3]}-${br[2]}-${br[1]}`
    const parsed = new Date(serial)
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split('T')[0]
    }
  }

  // Se for número serial do Excel
  if (typeof serial === 'number' && serial >= 1) {
    const epoch = new Date(Date.UTC(1899, 11, 30))
    const date = new Date(epoch.getTime() + serial * 86400000)
    return date.toISOString().split('T')[0]
  }

  return null
}
