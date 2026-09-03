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
  { value: 'abonado_ambev',  label: 'Abonado Ambev',   color: 'green' },
  { value: 'parcial_ambev',  label: 'Parcial Ambev',   color: 'teal' },
] as const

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
  TITULO:               { header: 'Título' },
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
