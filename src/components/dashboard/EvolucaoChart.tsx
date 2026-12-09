import type { ReactNode } from 'react'
import {
  ResponsiveContainer, ComposedChart, Line, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, LabelList,
} from 'recharts'
import { formatCurrency } from '@/lib/utils'

export type ModoEvolucao = 'ano' | 'mes' | 'semana'

export interface PontoEvolucao {
  chave: string
  label: string
  qtd: number
  valor: number
}

interface EvolucaoChartProps {
  pontos: PontoEvolucao[]
  dark: boolean
  avisoPeriodoLongo?: string
}

// Cores do próprio app (gradiente azul->roxo já usado nos botões principais —
// ver Sidebar/Button) — esse gráfico tem 2 séries (quantidade e valor), por
// isso leva legenda (ver abaixo) — a identidade de cada uma não pode
// depender só da cor.
const CORES = {
  linha: { light: '#2563eb', dark: '#60a5fa' },   // blue-600 / blue-400
  barra: { light: '#9333ea', dark: '#c084fc' },   // purple-600 / purple-400
}

// Acima desse tanto de pontos, rótulo em cima de cada barra/ponto vira
// ilegível (muita coisa espremida) — some com os rótulos e deixa só o
// tooltip no hover levar o valor exato (pedido: "não deixar os rótulos se
// sobrepor"). "Semana" sempre tem 7 pontos, "Ano" até 12-36, "Mês" pode
// passar de 100 dias — por isso o corte.
const LIMITE_ROTULOS = 14

// Número puro, sem "R$" nem abreviação ("mil"/"M") — ex.: 16720 -> "16.720".
function formatInteiro(n: number): string {
  return Math.round(n).toLocaleString('pt-BR')
}

// Quantidade (contagem) e valor (R$) têm escalas bem diferentes, então isso
// é tecnicamente um gráfico de 2 eixos — normalmente evitado (rescala pode
// sugerir correlação que não existe), mas aqui é pedido explícito pra
// ganhar espaço/visual; mitigado por: cor do eixo bate com a cor da série
// (dá pra saber qual eixo é de qual sem precisar ler a legenda) + legenda
// sempre visível.
export function EvolucaoChart({ pontos, dark, avisoPeriodoLongo }: EvolucaoChartProps) {
  const corLinha = dark ? CORES.linha.dark : CORES.linha.light
  const corBarra = dark ? CORES.barra.dark : CORES.barra.light
  // Mais sutil no claro (fundo quase branco já dá contraste alto até pra
  // cinza claro) do que no escuro.
  const corGrade = dark ? '#374151' : '#f0f0f0'
  const corTexto = dark ? '#9ca3af' : '#6b7280'
  const corSurface = dark ? '#1f2937' : '#ffffff'

  if (avisoPeriodoLongo) {
    return (
      <div className="flex items-center justify-center h-32 text-sm text-gray-400 dark:text-gray-500 text-center px-4">
        {avisoPeriodoLongo}
      </div>
    )
  }

  if (pontos.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-sm text-gray-400 dark:text-gray-500">
        Nenhum vale no período selecionado.
      </div>
    )
  }

  const mostrarRotulos = pontos.length <= LIMITE_ROTULOS

  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart data={pontos} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="0" stroke={corGrade} vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: corTexto }} axisLine={{ stroke: corGrade }} tickLine={false} />
        <YAxis
          yAxisId="qtd"
          width={36}
          tick={{ fontSize: 11, fill: corLinha }}
          axisLine={false}
          tickLine={false}
          allowDecimals={false}
        />
        <YAxis
          yAxisId="valor"
          orientation="right"
          width={64}
          tick={{ fontSize: 11, fill: corBarra }}
          axisLine={false}
          tickLine={false}
          tickFormatter={formatInteiro}
        />
        <Tooltip
          cursor={{ fill: dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' }}
          contentStyle={{
            backgroundColor: corSurface,
            border: `1px solid ${corGrade}`,
            borderRadius: 8,
            fontSize: 12,
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          }}
          labelStyle={{ color: corTexto, fontWeight: 600, marginBottom: 2 }}
          formatter={(value: number, name: string) => name === 'Valor total' ? [formatCurrency(value), name] : [`${value} vale${value !== 1 ? 's' : ''}`, name]}
        />
        <Legend
          wrapperStyle={{ fontSize: 12, color: corTexto }}
          formatter={(value: string) => <span style={{ color: corTexto }}>{value}</span>}
        />
        <Bar yAxisId="valor" dataKey="valor" name="Valor total" fill={corBarra} radius={[4, 4, 0, 0]} maxBarSize={28}>
          {mostrarRotulos && (
            <LabelList
              dataKey="valor"
              position="top"
              formatter={(v: ReactNode) => Number(v) > 0 ? formatInteiro(Number(v)) : ''}
              style={{ fontSize: 10, fill: corBarra }}
            />
          )}
        </Bar>
        <Line
          yAxisId="qtd"
          type="monotone"
          dataKey="qtd"
          name="Vales"
          stroke={corLinha}
          strokeWidth={2}
          activeDot={{ r: 5 }}
          // LabelList como filho de <Line> não estava desenhando nada no
          // Recharts 3 (ComposedChart com 2 eixos Y) — por isso o rótulo da
          // linha é desenhado aqui, junto com o próprio marcador do ponto,
          // que a gente já sabe que funciona.
          dot={(props: { cx?: number; cy?: number; value?: number; index?: number }) => {
            const { cx, cy, value, index } = props
            if (cx == null || cy == null) return <g key={`dot-${index}`} />
            return (
              <g key={`dot-${index}`}>
                <circle cx={cx} cy={cy} r={3} fill={corLinha} stroke={corSurface} strokeWidth={1.5} />
                {mostrarRotulos && !!value && (
                  <text x={cx} y={cy - 10} textAnchor="middle" fontSize={10} fontWeight={600} fill={corLinha}>
                    {value}
                  </text>
                )}
              </g>
            )
          }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}
