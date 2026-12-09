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
export type ValeStatus = 'pendente' | 'em_analise' | 'tratado' | 'absorvido' | 'abono_futuro' | 'abonado_ambev'

// Situação da autorização de desconto (documento impresso/assinado depois de
// lançar o vale no Ginfo) — também MANUAL e por MAPA, igual ValeStatus.
// "ok"/"nok"/"recusou" são escolha de quem faz a gestão; "na" é sempre
// CALCULADO (nunca escolhido manualmente — ver assinaturaEfetiva em
// useVales.ts/ValesTable.tsx): quando o mapa está Abonado Ambev (manual OU
// 100% abonado pela Ação TP/Ação Ambev, ver lib/vale-abono.ts) ou Absorvido,
// não existe desconto a autorizar, então nunca precisa de assinatura.
export type Assinatura = 'ok' | 'nok' | 'recusou' | 'na'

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
  // Autorização de desconto assinada (ou não) — ver Assinatura acima. Novo
  // mapa sempre entra "nok" (ver importVales em lib/db.ts); o valor gravado
  // aqui é ignorado na exibição/filtro quando o mapa está Abonado Ambev ou
  // Absorvido (vira "na" automaticamente — ver assinaturaEfetiva).
  assinatura: Assinatura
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
  // Justificativa escrita ao reprovar no Promax — justificativaTp é da
  // transportadora, justificativaAmbev é da Ambev (2ª coluna "Justificativa"
  // da planilha, lida por occurrence — ver VALE_COL em lib/constants.ts).
  justificativaTp: string | null
  justificativaAmbev: string | null
  titulo: string | null
  // Vencimento do boleto (ISO YYYY-MM-DD) — vem direto da planilha da Ambev
  // (gerado por ela no momento em que o título é criado, não é algo que a
  // gente define), repetido em toda linha do mesmo título. Ver subpágina
  // Nota de Débito, que agrega isso por título.
  dataVencimento: string | null
  importacaoId: string
  // Posição original do item na planilha (0, 1, 2...) — o Firestore não tem
  // ID autoincremento ordenável como o Dexie tinha, então isso é o que
  // garante reabrir os itens de um mapa na mesma ordem em que vieram (ver
  // fetchMapaGroup em lib/db.ts).
  itemIndex: number
  criadoEm: string
  // "Já lançado no Ginfo" (sistema que gera o termo de desconto pra colher
  // assinatura — ver lib/ginfo-export.ts) — por MAPA, igual status/
  // assinatura. Marcado automaticamente ao exportar os vales selecionados,
  // mas editável à mão (ver TratativaPanel.tsx).
  lancadoGinfo: boolean
  lancadoGinfoEm: string | null
  // Observação manual pro export do Ginfo (ver lib/ginfo-export.ts) — por
  // padrão esse campo é gerado sozinho a partir da quantidade de cada
  // produto do mapa (ex.: "24 GFA VIDRO 1L / 10 GFA LATA..."); preenchendo
  // isso aqui, o texto digitado substitui o automático na exportação.
  // null/vazio = continua automático.
  observacaoManual: string | null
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
  // Mostrada só pro admin (ele enxerga mais de uma unidade misturada na
  // mesma tela) — ver coluna/filtro Unidade em ValesTable/ValesFilters.
  unidade: string
  // Usada só pra sinalizar o selo "AG" (agregado/freteiro) na tabela — ver
  // ValesTable.tsx e Freteiro acima.
  placa: string
  status: ValeStatus
  // Valor MANUAL gravado (ver Vale.assinatura) — quem exibe/filtra usa a
  // versão EFETIVA (força "na" se o mapa está Abonado Ambev/Absorvido), não
  // este campo direto. Ver assinaturaEfetiva em ValesTable.tsx/useVales.ts.
  assinatura: Assinatura
  data: string | null
  motorista: string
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
  lancadoGinfo: boolean
  lancadoGinfoEm: string | null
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
  // Copiado das linhas do mapa na hora de gravar — permite ao backend
  // restringir por unidade sem precisar de outra consulta (ver
  // server/src/lib/autorizacao.ts).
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
  matricula: string // MATR — chave estável do colaborador (é a própria chave primária no banco)
  unidade: string | null // escolhida na importação (ver ImportacaoPage/CadastroPage), não vem da planilha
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

// Freteiro = motorista terceirizado, sem matrícula/registro no Promax (por
// isso não entra no cadastro de Colaboradores) — identificado só pela placa
// do veículo. Cadastro manual (ver tela Cadastro, aba Freteiros); por
// enquanto só guarda a placa em si, sem mais detalhe.
export interface Freteiro {
  placa: string // chave — mesmo valor de Vale.placa, sempre maiúsculo (é a própria chave primária no banco)
  unidade: string | null
  criadoEm: string
}

export interface ValesFilter {
  vale?: string
  // Mais de um status pode ser marcado de uma vez (ver StatusMultiSelect) —
  // mapa entra no resultado se bater em QUALQUER um dos selecionados (OR).
  statuses?: ValeStatus[]
  // Mesma ideia, pra Assinatura (ver AssinaturaMultiSelect) — compara contra
  // o valor EFETIVO (ver assinaturaEfetiva em useVales.ts), não o gravado.
  assinaturas?: Assinatura[]
  mapa?: string
  placa?: string
  motorista?: string
  ajudante?: string
  // Só usado por admin (quem vê mais de uma unidade na mesma tela) — ver
  // UnidadeFilterSelect em ValesFilters.tsx.
  unidade?: string
  itemTipo?: string
  // Filtro de funil nas colunas Ação TP/Ação Ambev (ver AcaoFilterButton.tsx)
  // — mapa entra se QUALQUER linha dele bater em QUALQUER valor marcado
  // (OR/OR), igual o filtro de Título.
  acaoTransportadora?: string[]
  acao1Nivel?: string[]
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
  // Unidades liberadas pra esse login — vazio pra admin (não restringe por
  // unidade nenhuma). Um login "unidade" pode ter mais de uma.
  unidades: string[]
}

// Linha da tabela `usuarios` — login (e-mail/senha) e perfil (role/unidade)
// são a MESMA linha (ver server/src/schema.ts e lib/sessao.ts). Só admin
// cria/edita (tela Usuários — ver lib/criarUsuario.ts).
export interface Usuario {
  id: string // uuid gerado na criação (ver POST /api/usuarios)
  nome: string
  email: string
  role: Role
  unidades: string[] // vazio só faz sentido pra role='admin'
  criadoEm: string
}

// Abono futuro = vale cobrado/faturado indevidamente que JÁ entrou num
// boleto da Ambev (não tem mais como tirar de lá, mas também não pode ser
// descontado do colaborador) — classificação disparada ao escolher o status
// "Abono Futuro" na tratativa (ver TratativaPanel.tsx). Controla o crédito
// a recuperar junto à Ambev, por MAPA (mesma chave estável de sempre),
// independente do histórico de tratativa em si.
export type AbonoFuturoStatus = 'aberto' | 'encerrado'

export interface AbonoFuturo {
  id: string
  mapa: string
  unidade: string
  // Valor que foi cobrado indevidamente (pré-preenchido com o total a
  // cobrar do mapa no momento da classificação — ver TratativaPanel.tsx —
  // mas editável depois, pra cobrir o caso de só parte do mapa ser indevida).
  valorIndevido: number
  status: AbonoFuturoStatus
  observacao: string | null
  usuarioEmail: string | null
  criadoEm: string
  atualizadoEm: string
}

// Um registro de recuperação (desconto no boleto ou compensação futura —
// ver spec) contra o saldo de um AbonoFuturo. Só conta como recuperado
// quando há evidência registrada aqui, nunca só por promessa.
export interface AbonoFuturoRecuperacao {
  id: string
  abonoFuturoId: string
  valor: number
  data: string // ISO YYYY-MM-DD
  descricao: string | null
  usuarioEmail: string | null
  criadoEm: string
}

// Visão de listagem/detalhe — junta o AbonoFuturo com os dados do vale
// (placa/motorista/data) e os totais calculados (nunca gravados, como todo
// agregado deste app — ver lib/vale-abono.ts).
export interface AbonoFuturoResumo extends AbonoFuturo {
  vale: string | null
  placa: string | null
  motorista: string | null
  data: string | null
  valorRecuperado: number
  saldoPendente: number
}

// Nota de Débito = fechamento por TÍTULO (boleto), não por mapa — um título
// agrupa vários mapas, e pra enviar o boleto pra pagamento é preciso fechar
// uma ND com os vales que compõem ele (ver subpágina Nota de Débito). Sem
// registro ainda = 'aberta' por padrão (ver backend).
export type NotaDebitoStatus = 'aberta' | 'fechada'

export interface NotaDebitoResumo {
  titulo: string
  unidade: string
  status: NotaDebitoStatus
  fechadaEm: string | null
  // Vencimento do boleto (ISO YYYY-MM-DD) — vem direto de Vale.dataVencimento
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
// título (uma linha abonada pela Ambev não tem título — não foi cobrada,
// não compõe boleto nenhum — então já fica fora naturalmente). É esse
// número que precisa bater com o boleto físico; diferente do valor
// "cobrada" usado na exportação pro Ginfo (ver lib/ginfo-export.ts), que é
// sobre quem paga, não sobre o boleto em si.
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
