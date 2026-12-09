# Gestão de Vales

Controle dos vales físicos da Ambev (cobranças de diferença de produto e
vasilhame nas entregas), da planilha do Promax até o desconto da equipe ou a
recuperação do valor. React + Vite + TypeScript + Tailwind + Radix UI no
front; Node + Express + **PostgreSQL** no backend.

Telas: **Dashboard**, **Vales Físicos** (subpáginas Gestão de Vales, Abono
Futuro, Nota de Débito e Farol de Pendências), **Importação**, **Cadastro**
(Colaboradores, Freteiros, Unidades e — só admin — Prazos) e **Usuários** (só
admin).

## Perfis de acesso

| Perfil | O que vê e faz |
|---|---|
| **admin** | Tudo, de todas as unidades. Gerencia usuários, unidades e prazos; pode apagar vales por período ou seleção. |
| **unidade** | Só as unidades liberadas para ele (pode ter mais de uma). Importa vales e colaboradores, cadastra freteiros e trata os mapas **só das próprias unidades**. |

Cada vale carrega o campo `unidade` (a unidade da Ambev escolhida na
importação, ex. "CDD Petropolis") — **não confundir com a filial do LOG20**.
A restrição por unidade é garantida no **backend** (`requireAuth`/`requireAdmin`
+ `assertUnidadeOwnership`/`unidadeParaFiltro` em
[server/src/lib/autorizacao.ts](server/src/lib/autorizacao.ts)), não só na tela.

O número do **mapa** identifica o mapa no sistema inteiro: uma importação que
traga um mapa que já pertence a outra unidade é recusada por completo (ver
`POST /api/vales/import` em [server/src/routes/vales.ts](server/src/routes/vales.ts)).

## Rodando localmente

Precisa de um **PostgreSQL** (14 ou mais novo) acessível e de 2 processos — o
backend e o front, cada um no seu terminal:

```powershell
# terminal 1 — backend (API). Crie antes um banco vazio (ex.: gestao_vales).
cd server
npm install
$env:DATABASE_URL = "postgres://postgres:senha@localhost:5432/gestao_vales"
npm run dev          # http://localhost:3001 — cria as tabelas sozinho

# terminal 2 — front (Vite, com proxy de /api pro backend acima)
npm install
npm run dev          # http://localhost:5174
```

Abre em `http://localhost:5174`. Variáveis do backend em
[server/.env.example](server/.env.example).

### Primeiro admin

A tela de Usuários só existe *depois* de alguém estar logado como admin — o
primeiro é criado direto no banco, uma única vez:

```powershell
cd server
npx tsx src/cli/criar-admin.ts seu@email.com "suaSenhaForte" "Seu Nome"
# no build/servidor: node dist/cli/criar-admin.js ...
```

Depois, entre com essa conta e crie os demais usuários pela tela **Usuários**.

## Backend

Vive em [server/](server) — projeto Node/TypeScript separado, com seu próprio
`package.json`. Um único processo serve o front (`dist/`) e a API (`/api/*`)
na mesma porta (padrão 3001).

- **PostgreSQL** via `pg`. Conexão por `DATABASE_URL` **ou** em partes (`DB_HOST`, `DB_PORT`,
  `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSLMODE`) — em partes é como o Portal LOG20
  preenche o banco do servidor ("Usar o banco do servidor"). Se `DATABASE_URL` estiver
  preenchida, ela vale. Schema em [server/src/schema.ts](server/src/schema.ts),
  aplicado a cada início do servidor (idempotente: `CREATE TABLE IF NOT EXISTS`;
  colunas novas no futuro com `ADD COLUMN IF NOT EXISTS`). Datas ficam como
  texto ISO, igual ao formato que o front usa.
- **Sessão por cookie** `gv_sessao` (token opaco guardado na tabela
  `sessions`, não JWT) — ver [server/src/lib/sessao.ts](server/src/lib/sessao.ts).
  Trocar a senha ou apagar o usuário derruba a sessão na hora.
- **bcryptjs** para as senhas, e **limite de tentativas de login**: 5 erros
  seguidos na mesma conta e mesmo IP (ou 30 no mesmo IP) bloqueiam por 15
  minutos ([server/src/lib/limiteLogin.ts](server/src/lib/limiteLogin.ts)).
- O autor gravado no histórico (tratativas, abonos, importações, Notas de
  Débito) é sempre a conta logada, tirado da sessão no servidor.

A camada de dados do front fica isolada em [src/lib/db.ts](src/lib/db.ts), a
de login em [src/lib/auth.ts](src/lib/auth.ts) e o cliente HTTP em
[src/lib/api.ts](src/lib/api.ts); as telas não falam HTTP diretamente.

### Migrar do SQLite (servidor Windows antigo) para o PostgreSQL

Até dezembro de 2026 o sistema rodava num servidor Windows (serviço NSSM,
banco SQLite em `C:\gestao-vales\data\gestao_vales.sqlite`). Para levar os
dados para o PostgreSQL, uma única vez:

```powershell
cd server
npm run build
$env:DATABASE_URL = "postgres://..."            # banco de destino
node dist/cli/migrar-sqlite.js C:\caminho\gestao_vales.sqlite
```

- O arquivo SQLite é aberto só para leitura; tudo acontece numa transação.
- Recusa se o PostgreSQL já tiver dados (`--substituir` apaga e copia de novo).
- No fim confere a quantidade de linhas de cada tabela e o valor total dos
  vales; se algo não bater, nada fica gravado.
- As sessões não são copiadas: todos entram de novo uma vez.
- Use um backup tirado **com o serviço antigo parado** (ou o arquivo de
  `C:\gestao-vales\backups\`), para não perder o que for feito depois.

### Deploy

O destino é o **Portal LOG20** (solução em Docker, com o banco no PostgreSQL
do servidor e o login do portal na frente do login do sistema). O [Dockerfile](Dockerfile)
da raiz é o que o portal usa; em Configurações, "Usar o banco do servidor" preenche as
variáveis `DB_*` sozinho. Em qualquer
servidor: `npm ci && npm run build` na raiz (front) e em `server/` (API), e
`node server/dist/index.js` com `DATABASE_URL` definida.

## Importação

Aceita `.xlsx` ou `.csv` no formato de `modelo 02.12.02.01.xlsx`. As colunas são
lidas **pelo nome do cabeçalho** (não pela posição), então a planilha pode mudar
de ordem/quantidade de colunas entre exportações sem quebrar o import — ver
[src/lib/constants.ts](src/lib/constants.ts) (`VALE_COL`) e
[src/lib/xlsx-parser.ts](src/lib/xlsx-parser.ts).

A **unidade** é escolhida na tela de Importação e vale para todas as linhas do
arquivo (a coluna UNB da planilha é ignorada: o Ginfo e o Promax grafam a
mesma unidade de jeitos diferentes). Reimportar um mapa preserva o que já foi
trabalhado nele: status, assinatura, pessoa corrigida, "lançado no Ginfo" e
observação manual.

Colunas importadas: Vale, UNB (unidade), Data, Emissão Vale, Mapa, Placa (coluna
"Veículo" na planilha), Motorista + Cód. Motorista, Ajudante ×2 + Cód. Ajudante
×2, Valor, Item Tipo, Qtde Saída, Qtde Retorno, Item, Ação Transportadora, Ação
1º Nível, Título.

**Nota sobre encoding:** os *cabeçalhos* dessa planilha vêm gravados com uma
codificação corrompida pelo sistema de origem (ex.: "Veículo" salvo como
"VeÝculo", "Ação" como "AþÒo") — mas os *valores* das células já vêm em UTF-8
correto. Por isso o parser compara cabeçalhos ignorando acentos/símbolos (funciona
nos dois casos) e não mexe nos valores das células. Se um cabeçalho não for
encontrado, a tela mostra qual coluna está faltando.

## Abono Futuro

Vale faturado indevidamente: já entrou num boleto da Ambev (não tem mais como
tirar de lá), mas a cobrança é considerada indevida e também não pode ser
descontada do colaborador. Escolher o status **"Abono Futuro"** na tratativa
de um mapa (dentro de Gestão de Vales) cria, nos bastidores, um controle de
saldo a recuperar junto à Ambev — gerido na subpágina **Abono Futuro**.

Esse status é diferente dos outros nesse ponto: o mapa **continua** aparecendo
na visão padrão de Gestão de Vales (ele ainda compõe o boleto que já faturou,
não é algo arquivado) *e* passa a aparecer também em Abono Futuro, por outro
motivo — gerir o crédito pendente. Ver
[server/src/routes/vales.ts](server/src/routes/vales.ts) (otimização "só em
aberto" inclui `abono_futuro`) e
[server/src/routes/abonosFuturos.ts](server/src/routes/abonosFuturos.ts).

Saldo pendente = valor indevido − soma das recuperações registradas (desconto
no boleto ou compensação futura). Só conta como recuperado com uma evidência
registrada ali — nunca só por promessa de resolução da Ambev. O abono futuro
só pode ser encerrado manualmente (sem fechamento automático ao saldo zerar),
pra deixar explícito que alguém confirmou a recuperação.

## Prazo no Promax

Cada unidade da Ambev dá um prazo (em dias corridos, a partir da Emissão do
vale) pra tratar no Promax antes do vale aprovar sozinho e faturar a
transportadora — cadastrado manualmente na aba "Prazos por Unidade" dentro de
Importação (não vem de planilha nenhuma). A tabela de Gestão de Vales mostra um
marcador (dias restantes → "Amanhã" → "Hoje" → "Vencido") ao lado do vale — ver
[src/lib/prazo.ts](src/lib/prazo.ts).

## Escala

Volume esperado: ~5 mil vales/mês somando todas as unidades — bem dentro do
que o PostgreSQL resolve sem esforço (índices certos aguentam tranquilamente muito
mais que isso). Mesmo assim, a tela de Gestão de Vales mantém os mesmos
cuidados de antes pra não reler a base inteira a cada abertura (ver
`fetchMapasResumo` em [src/hooks/useVales.ts](src/hooks/useVales.ts)):

- A busca já vem restrita à unidade de quem está logado, direto na consulta
  (`GET /api/vales` — ver [server/src/routes/vales.ts](server/src/routes/vales.ts)).
- Por padrão só carrega os casos ainda em aberto (Pendente/Em Análise/Abono
  Futuro — esse último continua "em aberto" aqui porque o mapa continua
  compondo o boleto que já faturou); "Ver histórico completo" abre com o mês
  corrente preenchido, não sem limite de período — bate com o jeito que o
  time realmente usa isso (conferir o que compôs um título ao fechar o mês).
- Filtrar por Título ignora esses dois de propósito (busca específica, pode
  ser de um mês já fechado) — ver a ordem de prioridade completa no
  comentário de `fetchMapasResumo`.

A agregação por mapa (somar valor, calcular abono/status efetivo) continua
acontecendo no navegador, não no SQL — é lógica fina já testada (ver
[src/lib/vale-abono.ts](src/lib/vale-abono.ts)) que não compensa reescrever em
SQL pra esse volume.

## Próximos passos (em aberto)

- Publicar no Portal LOG20 (Dockerfile + manifesto da solução) e migrar os
  dados do servidor Windows com `migrar-sqlite`.
- Filtros adicionais na Gestão de Vales (Item Tipo, Ação Transportadora, Ação 1º Nível).
