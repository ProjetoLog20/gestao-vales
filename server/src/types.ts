// Formato de wire — espelha src/types/index.ts do front (mesmos nomes de
// campo, camelCase) de propósito, pra manter o contrato idêntico ao que já
// existia com o Firestore. Duplicado (não importado direto do front) pra o
// backend ficar autocontido — pode ser copiado pro servidor sem depender de
// nada fora da pasta server/. Se um campo mudar aqui, muda lá também.

export type ValeStatus = 'pendente' | 'em_analise' | 'tratado' | 'absorvido' | 'abono_futuro' | 'abonado_ambev'
export type Assinatura = 'ok' | 'nok' | 'recusou' | 'na'
export type Role = 'admin' | 'unidade'

export interface Vale {
  id?: string
  vale: string
  unidade: string
  status: ValeStatus
  assinatura: Assinatura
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
  motoristaCorrigido: boolean
  ajudante1Corrigido: boolean
  ajudante2Corrigido: boolean
  valor: number
  itemTipo: string
  qtdeSaida: number
  qtdeRetorno: number
  item: string
  acaoTransportadora: string
  acao1Nivel: string
  // Justificativa escrita ao reprovar no Promax — justificativaTp é da
  // transportadora, justificativaAmbev é da Ambev (2ª coluna "Justificativa"
  // da planilha, ver VALE_COL no front).
  justificativaTp: string | null
  justificativaAmbev: string | null
  titulo: string | null
  dataVencimento: string | null
  importacaoId: string | null
  itemIndex: number
  criadoEm: string
  lancadoGinfo: boolean
  lancadoGinfoEm: string | null
  // Observação manual pro export do Ginfo (ver lib/ginfo-export.ts no
  // front) — null/vazio = export continua gerando sozinho a partir da
  // quantidade de cada produto do mapa.
  observacaoManual: string | null
}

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
  justificativaTp: string | null
  justificativaAmbev: string | null
  titulo: string | null
  dataVencimento: string | null
}

export interface ValesFilter {
  vale?: string
  statuses?: ValeStatus[]
  assinaturas?: Assinatura[]
  mapa?: string
  placa?: string
  motorista?: string
  itemTipo?: string
  acaoTransportadora?: string
  acao1Nivel?: string
  dateFrom?: string
  dateTo?: string
  titulos?: string[]
}

export interface Importacao {
  id?: string
  arquivoNome: string
  totalLinhas: number
  ignoradas: number
  criadoEm: string
  usuarioEmail: string | null
}

export interface Tratativa {
  id?: string
  mapa: string
  unidade: string
  statusAnterior: ValeStatus
  statusNovo: ValeStatus
  observacao: string | null
  usuarioEmail: string | null
  criadoEm: string
}

export interface Colaborador {
  id?: string
  matricula: string
  unidade: string | null
  status: string
  promax: string
  nome: string
  filial: string
  funcao: string
  criadoEm: string
  atualizadoEm: string
}

export interface ParsedColaborador {
  matricula: string
  status: string
  promax: string
  nome: string
  filial: string
  funcao: string
}

export interface Prazo {
  id?: string
  unidade: string
  prazoDias: number
  criadoEm: string
  atualizadoEm: string
}

export interface Freteiro {
  placa: string
  unidade: string | null
  criadoEm: string
}

export interface AuthUser {
  id: string
  email: string
  role: Role
  // Unidades liberadas pra esse login (N:N — ver tabela usuario_unidades em
  // schema.ts) — vazio pra admin (não restringe por unidade nenhuma).
  unidades: string[]
}

export interface Usuario {
  id: string
  nome: string
  email: string
  role: Role
  unidades: string[]
  criadoEm: string
}

// Quem está autenticado numa request — usado pelos middlewares/rotas pra
// decidir escopo (ver assertUnidadeOwnership em lib/autorizacao.ts).
export interface Caller {
  id: string
  // E-mail da conta logada — é o que vai para o histórico (usuario_email),
  // nunca um valor enviado pelo navegador.
  email: string
  role: Role
  unidades: string[]
}

export type AbonoFuturoStatus = 'aberto' | 'encerrado'

export interface AbonoFuturo {
  id: string
  mapa: string
  unidade: string
  valorIndevido: number
  status: AbonoFuturoStatus
  observacao: string | null
  usuarioEmail: string | null
  criadoEm: string
  atualizadoEm: string
}

export interface AbonoFuturoRecuperacao {
  id: string
  abonoFuturoId: string
  valor: number
  data: string
  descricao: string | null
  usuarioEmail: string | null
  criadoEm: string
}

export interface AbonoFuturoResumo extends AbonoFuturo {
  vale: string | null
  placa: string | null
  motorista: string | null
  data: string | null
  valorRecuperado: number
  saldoPendente: number
}

export type NotaDebitoStatus = 'aberta' | 'fechada'

// Resumo por TÍTULO (boleto) — quantidadeMapas/valorTotal são sempre
// calculados a partir de `vales` (SUM/COUNT), nunca gravados; só
// status/fechadaEm vêm de uma linha em `notas_debito` quando existe (ver
// routes/notasDebito.ts — sem registro, status é 'aberta' por padrão).
export interface NotaDebitoResumo {
  titulo: string
  unidade: string
  status: NotaDebitoStatus
  fechadaEm: string | null
  // Vencimento do boleto (ISO YYYY-MM-DD) — vem de vales.data_vencimento
  // (a Ambev gera isso junto com o título), não é editável aqui. null só
  // pra vales importados antes dessa coluna existir na planilha.
  vencimento: string | null
  usuarioEmail: string | null
  criadoEm: string
  atualizadoEm: string
  quantidadeMapas: number
  valorTotal: number
}

// valorTotal aqui é a soma só das linhas do mapa que pertencem a ESSE
// título (WHERE titulo = ? na query — ver routes/notasDebito.ts). Uma linha
// abonada pela Ambev não tem título (não foi cobrada, não compõe boleto
// nenhum), então já fica fora da soma naturalmente — sem precisar checar
// Ação TP/Ação Ambev aqui. É esse número que precisa bater com o boleto
// físico; diferente do valor "cobrada" usado na exportação pro Ginfo (ver
// src/lib/ginfo-export.ts no front), que é sobre quem paga, não sobre o
// boleto em si.
export interface NotaDebitoMapa {
  mapa: string
  vale: string
  placa: string
  motorista: string
  data: string | null
  valorTotal: number
}

export interface NotaDebitoDetalhe {
  notaDebito: NotaDebitoResumo
  mapas: NotaDebitoMapa[]
}
