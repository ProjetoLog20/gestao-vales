# Gestão de Vales

Layout, login e menu reaproveitados do `painel_multas` (React + Vite + TypeScript
+ Tailwind + Radix UI). Telas: **Vales Físicos** (subpáginas Gestão de Vales e
Abono Futuro — ver seção própria abaixo), **Importação** (com o cadastro
de Prazos por unidade), **Cadastro** (abas Colaboradores e Freteiros) e
**Usuários** — as três últimas só para admin.

Backend próprio (Node + Express + SQLite) hospedado num servidor da empresa,
acessado via Tailscale — ver seção "Backend" abaixo. *(Migrou de Firebase
pra isso — ver histórico do git/`.claude/plans` se precisar do contexto da
decisão.)*

## Rodando localmente

Precisa de 2 processos — o backend e o front, cada um no seu terminal:

```bash
# terminal 1 — backend (API + banco SQLite)
cd server
npm install
npm run dev          # http://localhost:3001

# terminal 2 — front (Vite, com proxy de /api pro backend acima)
npm install
npm run dev          # http://localhost:5174
```

Abre em `http://localhost:5174`. Não precisa de nenhuma variável de ambiente
pra rodar local — o banco SQLite é criado sozinho em `server/data/dev.sqlite`
(gitignored) na primeira vez que o backend sobe.

### Primeiro admin

A tela de Usuários só existe *depois* de alguém já estar logado como admin —
então o primeiro precisa ser criado direto no banco, uma única vez:

```bash
cd server
npx tsx scripts/seed-admin.ts seu@email.com suaSenha "Seu Nome"
```

Depois disso, logue com essa conta e crie os demais usuários (admins e um por
pessoa de cada unidade) pela tela **Usuários**.

## Backend (servidor próprio)

Vive em [server/](server) — projeto Node/TypeScript separado, com seu próprio
`package.json`. Usa:

- **SQLite** (módulo `node:sqlite`, embutido no Node desde a 22.5 — sem
  dependência nativa pra instalar) como banco. Schema em
  [server/src/schema.ts](server/src/schema.ts).
- **Sessão por cookie** (token opaco guardado numa tabela `sessions`, não
  JWT) — ver [server/src/lib/sessao.ts](server/src/lib/sessao.ts). Revogar
  (desativar usuário, resetar senha) derruba a sessão na hora.
- **bcryptjs** pra hash de senha (puro JS, sem passo de build nativo).

A camada de dados do front continua isolada em
[src/lib/db.ts](src/lib/db.ts) e a de login em [src/lib/auth.ts](src/lib/auth.ts)
— mesmo princípio de antes (só essas peças, + [src/lib/api.ts](src/lib/api.ts),
sabem que o backend fala HTTP; as telas não mexem com isso diretamente).

### Isolamento por unidade

Cada vale carrega o campo `unidade` (coluna **UNB** da planilha da Ambev, ex.
"CRBS S/A – CDD Petropolis") — **não confundir com a unidade/filial do LOG20**.
Um login com perfil "Unidade" só lê/edita vales da própria unidade — isso é
garantido no **backend** (middleware `requireAuth`/`requireAdmin` +
`assertUnidadeOwnership`/`unidadeParaFiltro` em
[server/src/lib/autorizacao.ts](server/src/lib/autorizacao.ts)), não só na
tela. Essa é a peça que antes era o `firestore.rules`. Admin vê tudo.

### Deploy no servidor da empresa

1. Instalar Node (22+) no servidor.
2. Copiar o repo, buildar os dois lados:
   ```bash
   npm install && npm run build          # gera dist/ (front)
   cd server && npm install && npm run build   # gera server/dist/ (API)
   ```
3. Rodar `node server/dist/index.js` como **serviço do Windows via NSSM**
   (sobe sozinho no boot, reinicia sozinho se cair) — ele serve o front
   (`dist/`) *e* a API (`/api/*`) no mesmo processo/porta.
4. Variáveis de ambiente do serviço: `PORT` (padrão 3001) e `DB_PATH`
   apontando pra **fora** da pasta de deploy do código (ex.
   `C:\gestao-vales\data\gestao_vales.sqlite`) — ver
   [server/.env.example](server/.env.example).
5. Instalar **Tailscale** no servidor e na máquina de cada pessoa do
   financeiro — acesso só pelo tailnet, sem nada exposto na internet.
6. Backup: tarefa agendada do Windows copiando o arquivo `.sqlite` (+ WAL)
   pra uma pasta datada, com rotação.

## Importação

Aceita `.xlsx` ou `.csv` no formato de `modelo 02.12.02.01.xlsx`. As colunas são
lidas **pelo nome do cabeçalho** (não pela posição), então a planilha pode mudar
de ordem/quantidade de colunas entre exportações sem quebrar o import — ver
[src/lib/constants.ts](src/lib/constants.ts) (`VALE_COL`) e
[src/lib/xlsx-parser.ts](src/lib/xlsx-parser.ts).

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
que SQLite resolve sem esforço (índices certos aguentam tranquilamente muito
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

- Deploy no servidor real da empresa + Tailscale (feito e testado só local
  até aqui).
- Exportação de vales tratados pro Ginfo (autorização de desconto em massa)
  — ver conversa/plano em andamento.
- Dashboard/relatórios sobre os vales.
- Filtros adicionais na Gestão de Vales (Item Tipo, Ação Transportadora, Ação 1º Nível).
