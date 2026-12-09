import type { Vale, AbonoAgregado, ValeStatus, Assinatura } from '@/types'

// Ação TP "Reprovado" + Ação Ambev "Aprovado" NESSA LINHA = a Ambev abonou
// esse item específico, não tem cobrança. É por linha, não por mapa/vale:
// um mapa quase sempre tem vários itens, e cada um pode ter um desfecho
// diferente (ex.: mapa 263758 — 3 itens abonados, 1 ainda cobrado). Por
// isso não é algo que fique gravado num campo "status" do mapa — é sempre
// calculado a partir da Ação TP/Ação Ambev de cada linha, na hora de exibir.
export function linhaAbonada(v: Pick<Vale, 'acaoTransportadora' | 'acao1Nivel'>): boolean {
  return v.acaoTransportadora === 'Reprovado' && v.acao1Nivel === 'Aprovado'
}

// Agregado do abono num mapa inteiro (ver MapaResumo em types/index.ts):
// nenhuma linha abonada, só algumas ("Parcial Ambev") ou todas ("Abonado
// Ambev"). Também calculado, nunca gravado — mesmo motivo do linhaAbonada.
export function abonoAgregado(linhas: Pick<Vale, 'acaoTransportadora' | 'acao1Nivel'>[]): AbonoAgregado {
  if (linhas.length === 0) return 'nenhum'
  const abonadas = linhas.filter(linhaAbonada).length
  if (abonadas === 0) return 'nenhum'
  return abonadas === linhas.length ? 'total' : 'parcial'
}

// Ordem preferida pra combinar valores de ação distintos dentro de um mapa
// (ex.: "Aprovado/Reprovado") — valores fora dessa lista entram no fim, na
// ordem em que aparecem.
const ORDEM_ACAO = ['Aprovado', 'Reprovado', 'Sem ação']

// Resume os valores de uma ação (Ação Transportadora ou Ação 1º Nível) de
// todas as linhas de um mapa numa string só. A Ação Transportadora, na
// prática, é sempre igual em todo o mapa — a transportadora reprova o vale
// inteiro, nunca só parte dele. Já a Ação Ambev pode divergir por item (é
// isso que gera o abono parcial — ver abonoAgregado acima); quando isso
// acontece, aparece combinada (ex.: "Aprovado/Reprovado") em vez de
// escolher um valor qualquer e esconder o resto.
// Status EFETIVO de um mapa (ver ValeStatus em types/index.ts) — quando
// TODAS as linhas já foram abonadas pela Ambev (abonoAgregado === 'total'),
// isso manda mais que o status manual da tratativa. Centralizado aqui (não
// só em ValesTable.tsx) porque a assinaturaEhForcadaNA abaixo e o filtro em
// useVales.ts precisam exatamente da mesma conta — foi divergir essas duas
// contas que causou o mapa "Pendente" 100% abonado aparecer mesmo sem
// "Abonado Ambev" estar marcado no filtro de Status (bug já corrigido).
export function statusEfetivo(abono: AbonoAgregado, statusManual: ValeStatus): ValeStatus {
  return abono === 'total' ? 'abonado_ambev' : statusManual
}

// Mapa nunca precisa de autorização de desconto assinada (ver Assinatura em
// types/index.ts) quando: já está Abonado Ambev (manual ou calculado) ou
// Absorvido (não vai ser descontado de ninguém), OU a placa é de um
// freteiro cadastrado (ver tela Cadastro — freteiro não tem desconto em
// folha, então não tem autorização pra colher). `placasFreteiro` vem de
// fetchFreteiros (ver lib/db.ts).
export function assinaturaEhForcadaNA(opts: {
  abono: AbonoAgregado
  status: ValeStatus
  placa: string
  placasFreteiro: Set<string>
}): boolean {
  const statusEf = statusEfetivo(opts.abono, opts.status)
  return statusEf === 'abonado_ambev' || statusEf === 'absorvido' || opts.placasFreteiro.has(opts.placa)
}

// Valor EFETIVO de Assinatura — "na" por cima do que estiver gravado quando
// assinaturaEhForcadaNA, senão o valor manual mesmo (ver Vale.assinatura).
export function assinaturaEfetiva(opts: {
  abono: AbonoAgregado
  status: ValeStatus
  assinatura: Assinatura
  placa: string
  placasFreteiro: Set<string>
}): Assinatura {
  return assinaturaEhForcadaNA(opts) ? 'na' : opts.assinatura
}

export function resumirAcoes(valores: (string | null)[]): string {
  const distintos = [...new Set(valores.filter((v): v is string => !!v))]
  distintos.sort((a, b) => {
    const ia = ORDEM_ACAO.indexOf(a)
    const ib = ORDEM_ACAO.indexOf(b)
    if (ia === -1 && ib === -1) return 0
    if (ia === -1) return 1
    if (ib === -1) return -1
    return ia - ib
  })
  return distintos.join('/')
}
