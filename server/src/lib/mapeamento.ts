// Converte linha crua do SQLite (snake_case, booleano como 0/1) pro formato
// de wire (camelCase — ver types.ts) que o front espera, idêntico ao que o
// Firestore devolvia. Ponto único de conversão — toda rota que lê `vales`
// passa por aqui, pra nunca ter 2 lugares divergindo em como mapear um campo.
import type { Vale, Colaborador, Prazo, Freteiro, Tratativa, Usuario, AbonoFuturo, AbonoFuturoRecuperacao } from '../types.js'

type ValeRow = {
  id: number
  vale: string
  unidade: string
  status: string
  assinatura: string
  data: string | null
  emissao_vale: string | null
  mapa: string
  placa: string
  motorista: string
  cod_motorista: string | null
  ajudante1: string | null
  cod_ajudante1: string | null
  ajudante2: string | null
  cod_ajudante2: string | null
  motorista_corrigido: number
  ajudante1_corrigido: number
  ajudante2_corrigido: number
  valor: number
  item_tipo: string
  qtde_saida: number
  qtde_retorno: number
  item: string
  acao_transportadora: string
  acao1_nivel: string
  justificativa_tp: string | null
  justificativa_ambev: string | null
  titulo: string | null
  data_vencimento: string | null
  importacao_id: number | null
  item_index: number
  criado_em: string
  lancado_ginfo: number
  lancado_ginfo_em: string | null
  observacao_manual: string | null
}

export function valeFromRow(r: ValeRow): Vale {
  return {
    id: String(r.id),
    vale: r.vale,
    unidade: r.unidade,
    status: r.status as Vale['status'],
    assinatura: r.assinatura as Vale['assinatura'],
    data: r.data,
    emissaoVale: r.emissao_vale,
    mapa: r.mapa,
    placa: r.placa,
    motorista: r.motorista,
    codMotorista: r.cod_motorista,
    ajudante1: r.ajudante1,
    codAjudante1: r.cod_ajudante1,
    ajudante2: r.ajudante2,
    codAjudante2: r.cod_ajudante2,
    motoristaCorrigido: Boolean(r.motorista_corrigido),
    ajudante1Corrigido: Boolean(r.ajudante1_corrigido),
    ajudante2Corrigido: Boolean(r.ajudante2_corrigido),
    valor: r.valor,
    itemTipo: r.item_tipo,
    qtdeSaida: r.qtde_saida,
    qtdeRetorno: r.qtde_retorno,
    item: r.item,
    acaoTransportadora: r.acao_transportadora,
    acao1Nivel: r.acao1_nivel,
    justificativaTp: r.justificativa_tp,
    justificativaAmbev: r.justificativa_ambev,
    titulo: r.titulo,
    dataVencimento: r.data_vencimento,
    importacaoId: r.importacao_id != null ? String(r.importacao_id) : null,
    itemIndex: r.item_index,
    criadoEm: r.criado_em,
    lancadoGinfo: Boolean(r.lancado_ginfo),
    lancadoGinfoEm: r.lancado_ginfo_em,
    observacaoManual: r.observacao_manual,
  }
}

type TratativaRow = {
  id: number
  mapa: string
  unidade: string
  status_anterior: string
  status_novo: string
  observacao: string | null
  usuario_email: string | null
  criado_em: string
}

export function tratativaFromRow(r: TratativaRow): Tratativa {
  return {
    id: String(r.id),
    mapa: r.mapa,
    unidade: r.unidade,
    statusAnterior: r.status_anterior as Tratativa['statusAnterior'],
    statusNovo: r.status_novo as Tratativa['statusNovo'],
    observacao: r.observacao,
    usuarioEmail: r.usuario_email,
    criadoEm: r.criado_em,
  }
}

type ColaboradorRow = {
  matricula: string
  unidade: string | null
  status: string
  promax: string
  nome: string
  filial: string
  funcao: string
  criado_em: string
  atualizado_em: string
}

export function colaboradorFromRow(r: ColaboradorRow): Colaborador {
  return {
    id: r.matricula,
    matricula: r.matricula,
    unidade: r.unidade,
    status: r.status,
    promax: r.promax,
    nome: r.nome,
    filial: r.filial,
    funcao: r.funcao,
    criadoEm: r.criado_em,
    atualizadoEm: r.atualizado_em,
  }
}

type PrazoRow = { unidade: string; prazo_dias: number; criado_em: string; atualizado_em: string }

export function prazoFromRow(r: PrazoRow): Prazo {
  return {
    id: r.unidade,
    unidade: r.unidade,
    prazoDias: r.prazo_dias,
    criadoEm: r.criado_em,
    atualizadoEm: r.atualizado_em,
  }
}

type FreteiroRow = { placa: string; unidade: string | null; criado_em: string }

export function freteiroFromRow(r: FreteiroRow): Freteiro {
  return { placa: r.placa, unidade: r.unidade, criadoEm: r.criado_em }
}

type UsuarioRow = { id: string; nome: string; email: string; role: string; criado_em: string }

export function usuarioFromRow(r: UsuarioRow, unidades: string[]): Usuario {
  return {
    id: r.id,
    nome: r.nome,
    email: r.email,
    role: r.role as Usuario['role'],
    unidades,
    criadoEm: r.criado_em,
  }
}

type AbonoFuturoRow = {
  id: number
  mapa: string
  unidade: string
  valor_indevido: number
  status: string
  observacao: string | null
  usuario_email: string | null
  criado_em: string
  atualizado_em: string
}

export function abonoFuturoFromRow(r: AbonoFuturoRow): AbonoFuturo {
  return {
    id: String(r.id),
    mapa: r.mapa,
    unidade: r.unidade,
    valorIndevido: r.valor_indevido,
    status: r.status as AbonoFuturo['status'],
    observacao: r.observacao,
    usuarioEmail: r.usuario_email,
    criadoEm: r.criado_em,
    atualizadoEm: r.atualizado_em,
  }
}

type AbonoFuturoRecuperacaoRow = {
  id: number
  abono_futuro_id: number
  valor: number
  data: string
  descricao: string | null
  usuario_email: string | null
  criado_em: string
}

export function abonoFuturoRecuperacaoFromRow(r: AbonoFuturoRecuperacaoRow): AbonoFuturoRecuperacao {
  return {
    id: String(r.id),
    abonoFuturoId: String(r.abono_futuro_id),
    valor: r.valor,
    data: r.data,
    descricao: r.descricao,
    usuarioEmail: r.usuario_email,
    criadoEm: r.criado_em,
  }
}
