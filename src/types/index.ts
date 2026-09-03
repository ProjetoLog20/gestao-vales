// Status MANUAL da tratativa. Um "vale" pode ter várias linhas na planilha
// (uma por item cobrado — ex. garrafeira + garrafas de um mesmo mapa/vale),
// mas esse status é tratado como uma coisa só por caso: mudar o status
// atualiza todas as linhas que pertencem ao mesmo MAPA (não ao mesmo número
// de vale — ver nota em Vale.mapa abaixo).
//
// "abonado_ambev" aqui é só mais uma opção manual do dropdown — o badge
// verde "Abonado Ambev" que aparece sozinho na tabela por LINHA é outra
// coisa, calculado (não gravado) a partir da Ação TP/Ação Ambev de cada
// item (ver lib/vale-abono.ts). Um mapa raramente tem TODOS os itens
// abonados ao mesmo tempo, então esse cálculo por linha é o que importa
// no dia a dia.
export type ValeStatus = 'pendente' | 'em_analise' | 'tratado' | 'absorvido' | 'abonado_ambev'

// Um registro de vale — uma linha da planilha "modelo 02.12.02.01.xlsx".
// Os nomes dos campos aqui são os que o resto do app usa; o mapeamento
// para os cabeçalhos reais da planilha fica isolado em lib/xlsx-parser.ts.
export interface Vale {
  id?: string
  vale: string
  // Unidade da AMBEV que emitiu o vale (coluna "UNB" da planilha, ex.:
  // "CRBS S/A – CDD Petropolis") — NÃO é a mesma coisa que AuthUser.unidade
  // (essa é a unidade/filial do LOG20). É por essa unidade que o prazo pra
  // tratar no Promax é definido (ver Prazo abaixo) — cada UNB da Ambev pode
  // ter um prazo diferente antes do vale aprovar sozinho.
  unidade: string
  status: ValeStatus
  data: string | null // ISO YYYY-MM-DD — data do mapa/trecho
  // Data em que o vale foi emitido — é a partir dela que o prazo do Promax
  // conta (ver Prazo abaixo), não da `data` acima.
  emissaoVale: string | null
  // Referência estável do caso. O número do vale PODE MUDAR (se a Ambev
  // reprova no Promax e depois aprova, o vale é regerado com outro número
  // para o mesmo mapa) — por isso tratativa/status/histórico são sempre
  // agrupados por mapa, nunca pelo número do vale.
  mapa: string
  placa: string
  motorista: string
  // Código do motorista/ajudante — o mesmo valor da coluna PROMAX do
  // cadastro de colaboradores (ver Colaborador abaixo). Importado junto com
  // o nome e corrigido junto com ele (ver corrigirPessoaVale em lib/db.ts),
  // pra bater com o Ginfo quando os vales tratados forem exportados pra lá.
  codMotorista: string | null
  ajudante1: string | null
  codAjudante1: string | null
  ajudante2: string | null
  codAjudante2: string | null
  // true quando o campo foi corrigido manualmente (ver corrigirPessoaVale em
  // lib/db.ts). Nesse caso uma reimportação da planilha NÃO sobrescreve o
  // nome/código desse campo — mantém a correção, mesmo atualizando o resto
  // da linha (valor, ações, título etc.) com o que veio na planilha nova.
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
  titulo: string | null
  importacaoId: string
  // Posição original do item na planilha (0, 1, 2...) — o Firestore não tem
  // ID autoincremento ordenável como o Dexie tinha, então isso é o que
  // garante reabrir os itens de um mapa na mesma ordem em que vieram (ver
  // fetchMapaGroup em lib/db.ts).
  itemIndex: number
  criadoEm: string
}

// Agregado de abono de um mapa inteiro (calculado, nunca gravado — ver
// lib/vale-abono.ts): nenhuma linha abonada, algumas ("Parcial Ambev") ou
// todas ("Abonado Ambev").
export type AbonoAgregado = 'nenhum' | 'parcial' | 'total'

// Uma linha da tabela de vales representa o MAPA inteiro, não mais item por
// item — as linhas que o compõem (ver Vale acima) são somadas num valor
// total e o abono é agregado. Detalhe por item continua disponível na
// tratativa (TratativaPanel, tabela "Itens do mapa").
export interface MapaResumo {
  mapa: string
  vale: string
  status: ValeStatus
  data: string | null
  ajudante1: string | null
  ajudante2: string | null
  valorTotal: number
  abono: AbonoAgregado
  // Ação Transportadora combinada (na prática sempre 1 valor só — a
  // transportadora reprova o vale inteiro, nunca por item) e Ação Ambev
  // combinada (pode ter mais de um valor, ex. "Aprovado/Reprovado" — ver
  // resumirAcoes em lib/vale-abono.ts). String vazia = nenhuma linha tinha
  // valor ainda.
  acaoTransportadora: string
  acaoAmbev: string
  titulo: string | null
  // Data-limite (ISO) pra tratar esse mapa no Promax antes dele aprovar
  // sozinho — emissaoVale + Prazo.prazoDias da unidade do mapa. null quando
  // a unidade não tem prazo cadastrado ainda, ou o vale não tem emissão
  // (planilha antiga, importada antes desse campo existir) — ver
  // lib/prazo.ts pro cálculo do marcador exibido na tabela.
  dataLimite: string | null
}

// Prazo (em dias corridos, a partir da Emissão do vale) que uma unidade da
// Ambev (Vale.unidade, coluna UNB da planilha) dá pra tratar o vale no
// Promax antes dele aprovar sozinho e faturar a transportadora. Cadastro
// manual (tela dentro de Importação) porque cada unidade pode ter um prazo
// diferente e isso não vem em nenhuma planilha.
export interface Prazo {
  id?: string
  unidade: string // chave — mesmo valor de Vale.unidade
  prazoDias: number
  criadoEm: string
  atualizadoEm: string
}

export interface Importacao {
  id?: string
  arquivoNome: string
  totalLinhas: number
  ignoradas: number
  criadoEm: string
  usuarioEmail: string | null
}

// Um registro do histórico de tratativa de um mapa — criado toda vez que o
// status muda e/ou alguém registra um follow-up.
export interface Tratativa {
  id?: string
  mapa: string
  // Copiado das linhas do mapa na hora de gravar — permite às Regras de
  // Segurança do Firestore restringir por unidade sem precisar de outra
  // consulta (ver firestore.rules).
  unidade: string
  statusAnterior: ValeStatus
  statusNovo: ValeStatus
  observacao: string | null
  usuarioEmail: string | null
  criadoEm: string
}

// Cadastro (roster) de colaboradores, importado do Promax — usado como
// referência para conferir/corrigir nomes que às vezes vêm errados no
// relatório de vales (motorista/ajudante). De propósito só guarda essas 6
// colunas (nada de endereço, admissão etc.) pra não inchar a base à toa.
export interface Colaborador {
  id?: string
  matricula: string // MATR — chave estável do colaborador (é o próprio ID do documento no Firestore)
  status: string // STATUS (Ativo/Inativo/... conforme vier do Promax)
  promax: string // PROMAX
  nome: string // COLABORADOR — o campo mais sujeito a correção manual
  filial: string // FILIAL
  funcao: string // FUNCAO
  criadoEm: string
  atualizadoEm: string
}

export interface ColaboradoresFilter {
  busca?: string // procura em matrícula, nome, PROMAX
  filial?: string
  funcao?: string
  status?: string
}

export interface ValesFilter {
  vale?: string
  status?: ValeStatus
  mapa?: string
  placa?: string
  motorista?: string
  itemTipo?: string
  acaoTransportadora?: string
  acao1Nivel?: string
  dateFrom?: string
  dateTo?: string
  // Nº do(s) título(s) de boleto que a Ambev emite pra cobrar os vales — um
  // título agrupa vários vales/mapas, então filtrar por ele mostra tudo
  // que compõe aquele(s) boleto(s). Lista (não texto livre) porque o filtro
  // é um checklist tipo Excel com os títulos que já existem na base — ver
  // TituloFilterButton.tsx.
  titulos?: string[]
}

export type Role = 'admin' | 'unidade'

export interface AuthUser {
  id: string
  email: string
  role: Role
  unidade: string | null
}

// Documento em usuarios/{uid} (uid = Firebase Auth) — é o que dá role/
// unidade pra cada login (Firebase Auth sozinho não guarda campo
// customizado) e o que as Regras de Segurança do Firestore consultam pra
// autorizar o resto (ver firestore.rules). Só admin cria/edita (tela
// Usuários — ver lib/criarUsuario.ts).
export interface Usuario {
  id: string // = Firebase Auth uid
  nome: string
  email: string
  role: Role
  unidade: string | null // null só faz sentido pra role='admin'
  criadoEm: string
}
