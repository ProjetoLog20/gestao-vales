export const PAGE_SIZE = 50

// Status de tratativa de um mapa — na importação todo mapa novo entra como
// "pendente"; o usuário troca para "em_analise"/"tratado"/"absorvido"/"abonado_ambev"
// pelo painel de tratativa (clicando na linha na tabela). Isso é o status
// MANUAL do mapa. O badge "Abonado Ambev" que aparece sozinho na tabela por
// MAPA é outra coisa — é calculado a partir da Ação TP/Ação Ambev de cada
// item do mapa, nunca gravado (ver lib/vale-abono.ts). "Parcial Ambev" é a
// mesma ideia quando só PARTE dos itens do mapa foi abonada — por isso não
// tem entrada em ValeStatus nem aparece no <Select> de tratativa (ver
// filtro em TratativaPanel.tsx): não existe "marcar manualmente" como
// parcial, é sempre um cálculo.
export const VALE_STATUS_OPTIONS = [
  { value: 'pendente',       label: 'Pendente',        color: 'gray' },
  { value: 'em_analise',     label: 'Em Análise',      color: 'blue' },
  { value: 'tratado',        label: 'Desconto Equipe', color: 'orange' },
  { value: 'absorvido',      label: 'Absorvido',       color: 'red' },
  // Vale faturado indevidamente (já entrou num boleto da Ambev, não tem
  // mais como tirar de lá, mas também não é descontado do colaborador) —
  // escolher esse status dispara o controle de saldo a recuperar (ver
  // subpágina Abono Futuro e TratativaPanel.tsx).
  { value: 'abono_futuro',   label: 'Abono Futuro',    color: 'purple' },
  { value: 'abonado_ambev',  label: 'Abonado Ambev',   color: 'green' },
  { value: 'parcial_ambev',  label: 'Parcial Ambev',   color: 'teal' },
] as const

// Situação da autorização de desconto (ver Assinatura em types/index.ts).
// "na" fica aqui só pra dar cor/label ao badge — nunca aparece como opção
// escolhível num seletor manual (sempre calculado, ver assinaturaEfetiva).
export const ASSINATURA_OPTIONS = [
  { value: 'ok',       label: 'OK',       color: 'green' },
  { value: 'nok',      label: 'NOK',      color: 'orange' },
  { value: 'recusou',  label: 'Recusou',  color: 'red' },
  { value: 'na',       label: 'N/A',      color: 'gray' },
] as const

// Valores possíveis de Ação Transportadora/Ação 1º Nível (ver ORDEM_ACAO em
// lib/vale-abono.ts) — domínio fechado vindo do relatório da Ambev, usado
// pelo funil de filtro das colunas Ação TP/Ação Ambev (ver
// AcaoFilterButton.tsx). Diferente do filtro de Título, não precisa buscar
// no backend: são sempre esses 3 valores, não um por unidade.
export const ACAO_OPTIONS = ['Aprovado', 'Reprovado', 'Sem ação']

// Nomes de coluna (normalizados) esperados na planilha de vales
// (ex.: "modelo 02.12.02.01.xlsx"). Lidos por NOME — resistente a
// mudança de posição/quantidade de colunas entre exportações.
// `occurrence` seleciona a N-ésima ocorrência quando o cabeçalho se repete
// (ex.: "Ajudante" aparece duas vezes — uma para cada ajudante do mapa).
export const VALE_COL = {
  VALE:                 { header: 'Vale' },
  // UNB = unidade da Ambev que emitiu o vale (ex.: "CRBS S/A – CDD
  // Petropolis") — é o que referenciamos como "unidade" no cadastro de
  // prazos (ver Prazo em types/index.ts): o prazo pra tratar no Promax é
  // definido por ela, não pela filial do LOG20.
  UNIDADE:              { header: 'UNB' },
  DATA:                 { header: 'Data' },
  // Data em que o vale foi emitido/gerado — é a partir dela que o prazo do
  // Promax conta, não da Data (do mapa/trecho) acima.
  EMISSAO_VALE:         { header: 'Emissão Vale' },
  MAPA:                 { header: 'Mapa' },
  PLACA:                { header: 'Veículo' },
  MOTORISTA:            { header: 'Motorista' },
  COD_MOTORISTA:        { header: 'Cód. Motorista' },
  AJUDANTE_1:           { header: 'Ajudante', occurrence: 0 },
  COD_AJUDANTE_1:       { header: 'Cód. Ajudante', occurrence: 0 },
  AJUDANTE_2:           { header: 'Ajudante', occurrence: 1 },
  COD_AJUDANTE_2:       { header: 'Cód. Ajudante', occurrence: 1 },
  VALOR:                { header: 'Valor' },
  ITEM_TIPO:            { header: 'Item Tipo' },
  QTDE_SAIDA:           { header: 'Qtde Saída' },
  QTDE_RETORNO:         { header: 'Qtde Retorno' },
  ITEM:                 { header: 'Item' },
  ACAO_TRANSPORTADORA:  { header: 'Ação Transportadora' },
  ACAO_1_NIVEL:         { header: 'Ação 1º Nível' },
  // "Justificativa" aparece duas vezes na planilha — a 1ª é a justificativa
  // da transportadora (TP) quando ela reprova no Promax, a 2ª é da Ambev
  // (mesmo padrão de occurrence usado em Ajudante/Cód. Ajudante acima).
  JUSTIFICATIVA_TP:     { header: 'Justificativa', occurrence: 0 },
  JUSTIFICATIVA_AMBEV:  { header: 'Justificativa', occurrence: 1 },
  TITULO:               { header: 'Título' },
  // Vencimento do boleto — gerado pela Ambev no momento em que o título é
  // criado (não é algo que a gente define). Vem repetido em toda linha do
  // mesmo título, igual a própria coluna Título (ver subpágina Nota de
  // Débito, que agrega isso por título na hora de exibir).
  DATA_VENCIMENTO:      { header: 'Data Vencimento' },
} as const

// Nomes de coluna esperados na planilha de colaboradores (cadastro/roster
// exportado do Promax). Igual à VALE_COL acima: lidos por NOME, resistente
// a mudança de posição/quantidade de colunas entre exportações.
export const COLABORADOR_COL = {
  MATR:         { header: 'MATR' },
  STATUS:       { header: 'STATUS' },
  PROMAX:       { header: 'PROMAX' },
  COLABORADOR:  { header: 'COLABORADOR' },
  FILIAL:       { header: 'FILIAL' },
  FUNCAO:       { header: 'FUNCAO' },
} as const
