// Schema SQLite — ver plano em .claude/plans (migração Firebase → servidor
// próprio). Nomes de coluna em snake_case; timestamps ficam como string ISO
// (igual já era no Firestore) pra não exigir nenhuma conversão no front.
//
// Fica como string TS (não arquivo .sql separado) só pra não precisar de um
// passo de build extra copiando .sql pra dist/ — db.ts importa isso direto.
export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
  id         TEXT PRIMARY KEY,
  nome       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,
  role       TEXT NOT NULL CHECK (role IN ('admin', 'unidade')),
  senha_hash TEXT NOT NULL,
  criado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usuarios_nome ON usuarios(nome);

-- Unidades liberadas pra um login "unidade" (N:N — um usuário pode ter mais
-- de uma, ver routes/usuarios.ts e lib/autorizacao.ts). Só existe linha aqui
-- pra role='unidade'; admin não restringe, não precisa de linha nenhuma.
CREATE TABLE IF NOT EXISTS usuario_unidades (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  unidade    TEXT NOT NULL,
  PRIMARY KEY (usuario_id, unidade)
);
CREATE INDEX IF NOT EXISTS idx_usuario_unidades_usuario ON usuario_unidades(usuario_id);

-- Sessão de login — token opaco (não JWT, ver plano: revogação imediata
-- importa mais aqui do que evitar 1 lookup indexado por request).
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  criado_em  TEXT NOT NULL,
  expira_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_usuario ON sessions(usuario_id);

CREATE TABLE IF NOT EXISTS importacoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  arquivo_nome   TEXT NOT NULL,
  total_linhas   INTEGER NOT NULL,
  ignoradas      INTEGER NOT NULL,
  criado_em      TEXT NOT NULL,
  usuario_email  TEXT
);

CREATE TABLE IF NOT EXISTS vales (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  vale                 TEXT NOT NULL,
  unidade              TEXT NOT NULL,
  status               TEXT NOT NULL CHECK (status IN ('pendente','em_analise','tratado','absorvido','abono_futuro','abonado_ambev')),
  assinatura           TEXT NOT NULL CHECK (assinatura IN ('ok','nok','recusou','na')),
  data                 TEXT,
  emissao_vale         TEXT,
  mapa                 TEXT NOT NULL,
  placa                TEXT NOT NULL,
  motorista            TEXT NOT NULL,
  cod_motorista        TEXT,
  ajudante1            TEXT,
  cod_ajudante1        TEXT,
  ajudante2            TEXT,
  cod_ajudante2        TEXT,
  motorista_corrigido  INTEGER NOT NULL DEFAULT 0,
  ajudante1_corrigido  INTEGER NOT NULL DEFAULT 0,
  ajudante2_corrigido  INTEGER NOT NULL DEFAULT 0,
  valor                REAL NOT NULL,
  item_tipo            TEXT NOT NULL,
  qtde_saida           REAL NOT NULL,
  qtde_retorno         REAL NOT NULL,
  item                 TEXT NOT NULL,
  acao_transportadora  TEXT NOT NULL,
  acao1_nivel          TEXT NOT NULL,
  -- Justificativa escrita ao reprovar no Promax (ver VALE_COL no front) —
  -- justificativa_tp é da transportadora, justificativa_ambev é da Ambev.
  justificativa_tp     TEXT,
  justificativa_ambev  TEXT,
  titulo               TEXT,
  -- Vencimento do boleto (ISO YYYY-MM-DD) — vem da própria planilha da
  -- Ambev ("Data Vencimento"), gerado por ela junto com o título; repetido
  -- em toda linha do mesmo título (ver subpágina Nota de Débito).
  data_vencimento      TEXT,
  importacao_id        INTEGER REFERENCES importacoes(id),
  item_index           INTEGER NOT NULL,
  criado_em            TEXT NOT NULL,
  -- "Lançado no Ginfo" — sinaliza que o mapa já foi exportado/importado lá
  -- pra gerar o termo de desconto (ver lib/ginfo-export.ts no front e a rota
  -- PUT /mapa/:mapa/ginfo abaixo). Marcado automaticamente ao exportar, mas
  -- editável manualmente (mesmo padrão de Assinatura/correção de pessoa).
  lancado_ginfo        INTEGER NOT NULL DEFAULT 0,
  lancado_ginfo_em     TEXT,
  -- Observação manual pro export do Ginfo (ver lib/ginfo-export.ts) — por
  -- padrão esse campo é gerado sozinho a partir da quantidade de cada
  -- produto do mapa; preenchendo isso aqui, o texto digitado substitui o
  -- automático na exportação. NULL/vazio = continua automático. Preservado
  -- na reimportação, mesmo padrão de status/assinatura/pessoa corrigida.
  observacao_manual    TEXT
);
CREATE INDEX IF NOT EXISTS idx_vales_mapa           ON vales(mapa);
CREATE INDEX IF NOT EXISTS idx_vales_unidade_status  ON vales(unidade, status);
CREATE INDEX IF NOT EXISTS idx_vales_unidade_data    ON vales(unidade, data);
CREATE INDEX IF NOT EXISTS idx_vales_titulo          ON vales(titulo);

CREATE TABLE IF NOT EXISTS tratativas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  mapa            TEXT NOT NULL,
  unidade         TEXT NOT NULL,
  status_anterior TEXT NOT NULL,
  status_novo     TEXT NOT NULL,
  observacao      TEXT,
  usuario_email   TEXT,
  criado_em       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tratativas_mapa_criado ON tratativas(mapa, criado_em DESC);

-- Registro padronizado de unidades (nome oficial, cadastrado pelo admin) —
-- fonte única pra Prazos, Usuários (campo unidade) e pro seletor de unidade
-- na importação de vales/colaboradores, em vez de cada planilha/tela usar o
-- nome como vier (Ginfo e Promax grafam a mesma unidade diferente).
CREATE TABLE IF NOT EXISTS unidades (
  nome      TEXT PRIMARY KEY,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS colaboradores (
  matricula     TEXT PRIMARY KEY,
  unidade       TEXT,
  status        TEXT NOT NULL,
  promax        TEXT NOT NULL,
  nome          TEXT NOT NULL,
  filial        TEXT NOT NULL,
  funcao        TEXT NOT NULL,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_colaboradores_nome ON colaboradores(nome);
-- idx_colaboradores_unidade fica em db.ts (não aqui): numa base já existente
-- a coluna unidade só existe depois da migração, que roda DEPOIS deste SQL —
-- criar o índice aqui quebraria num banco antigo (coluna ainda não existe).

CREATE TABLE IF NOT EXISTS prazos (
  unidade       TEXT PRIMARY KEY,
  prazo_dias    INTEGER NOT NULL,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS freteiros (
  placa     TEXT PRIMARY KEY,
  unidade   TEXT,
  criado_em TEXT NOT NULL
);
-- idx_freteiros_unidade: mesmo motivo do comentário em colaboradores acima.

-- Abono futuro: vale faturado indevidamente que já entrou num boleto da
-- Ambev — controla o crédito a recuperar, por mapa. status_novo='abono_futuro'
-- na tratativa é o que dispara a criação de um registro aqui (ver rota
-- POST /api/abonos-futuros), mas a tabela é independente da tratativa:
-- reclassificar não duplica um registro aberto (ver buscarAbonoFuturoPorMapa
-- em routes/abonosFuturos.ts).
CREATE TABLE IF NOT EXISTS abonos_futuros (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  mapa           TEXT NOT NULL,
  unidade        TEXT NOT NULL,
  valor_indevido REAL NOT NULL,
  status         TEXT NOT NULL CHECK (status IN ('aberto','encerrado')) DEFAULT 'aberto',
  observacao     TEXT,
  usuario_email  TEXT,
  criado_em      TEXT NOT NULL,
  atualizado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_abonos_futuros_mapa            ON abonos_futuros(mapa);
CREATE INDEX IF NOT EXISTS idx_abonos_futuros_unidade_status  ON abonos_futuros(unidade, status);

-- Cada recuperação (desconto no boleto ou compensação futura — só conta
-- com evidência registrada aqui, nunca por promessa) contra o saldo de um
-- abono futuro. Saldo pendente = valor_indevido - SUM(valor) daqui.
CREATE TABLE IF NOT EXISTS abono_futuro_recuperacoes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  abono_futuro_id INTEGER NOT NULL REFERENCES abonos_futuros(id) ON DELETE CASCADE,
  valor           REAL NOT NULL,
  data            TEXT NOT NULL,
  descricao       TEXT,
  usuario_email   TEXT,
  criado_em       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_abono_recuperacoes_abono ON abono_futuro_recuperacoes(abono_futuro_id);

-- Fechamento de Nota de Débito por TÍTULO (boleto) — não por mapa: cada
-- título agrupa vários mapas, e a ND fecha o título inteiro de uma vez (ver
-- rota GET /api/vales/titulos, mesma chave). Sem registro aqui = 'aberta'
-- por padrão (não precisa criar linha pra todo título que existe, só
-- quando alguém de fato fecha/reabre — ver routes/notasDebito.ts).
-- Vencimento do boleto NÃO fica aqui — vem de vales.data_vencimento (a
-- Ambev já traz isso na planilha); essa tabela só guarda o fechamento
-- manual da ND em si (ver routes/notasDebito.ts).
CREATE TABLE IF NOT EXISTS notas_debito (
  titulo        TEXT PRIMARY KEY,
  unidade       TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('aberta','fechada')) DEFAULT 'aberta',
  fechada_em    TEXT,
  usuario_email TEXT,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
`
