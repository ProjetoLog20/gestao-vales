# Gestão de Vales

Layout, login e menu reaproveitados do `painel_multas` (React + Vite + TypeScript
+ Tailwind + Radix UI). Telas: **Gestão de Vales**, **Importação** (com o cadastro
de Prazos por unidade), **Colaboradores** e **Usuários** — as três últimas só
para admin.

## Rodando localmente

```bash
npm install
cp .env.example .env.local   # preencha com as chaves do seu projeto Firebase (ver abaixo)
npm run dev
```

Abre em `http://localhost:5173`.

## Backend (Firebase)

O app usa **Firestore** (banco) + **Firebase Authentication** (login) + **Firebase
Hosting** (hospedagem do build), tudo no plano gratuito (Spark). A camada de
dados fica isolada em [src/lib/db.ts](src/lib/db.ts) e a de login em
[src/lib/auth.ts](src/lib/auth.ts) — é só essas duas peças (+ o
[src/lib/firebase.ts](src/lib/firebase.ts) de inicialização) que sabem que o
backend é o Firebase; as telas não mexem com isso diretamente.

### Configurar um projeto (uma vez só)

1. [console.firebase.google.com](https://console.firebase.google.com) → novo
   projeto (Google Analytics pode desligar).
2. **Firestore Database** → criar em **modo produção** (nunca "modo teste") →
   região `southamerica-east1` (não dá pra trocar depois).
3. **Authentication** → Sign-in method → ativar **E-mail/Senha**.
4. **Hosting** → "Vamos começar" (registra o site; o deploy de verdade é via CLI,
   ver abaixo).
5. Configurações do projeto (engrenagem) → Geral → "Seus apps" → adicionar app
   Web → copiar as chaves (`firebaseConfig`) pro `.env.local` (ver `.env.example`).
6. Publicar as Regras de Segurança e os índices:
   ```bash
   npm install -g firebase-tools   # se ainda não tiver
   firebase login
   firebase use --add              # escolhe o projeto criado acima
   firebase deploy --only firestore:rules,firestore:indexes
   ```
   As regras ([firestore.rules](firestore.rules)) são o que realmente restringe
   cada login "unidade" aos próprios vales — não é só o filtro do app.

### Bootstrap do primeiro admin

A tela de Usuários (self-service, ver abaixo) só existe *depois* de alguém já
estar logado como admin — então o primeiro precisa ser criado manualmente, uma
única vez:

1. Firebase Console → Authentication → Users → **Add user** (e-mail + senha).
2. Firestore Database → coleção `usuarios` → novo documento com **ID = o uid**
   gerado no passo 1 → campos: `nome` (string), `email` (string, igual ao do
   passo 1), `role: "admin"`, `unidade: null`, `criadoEm` (string ISO, ex.
   `2026-01-01T00:00:00.000Z`).

Depois disso, logue com essa conta e crie os demais usuários (admins e um por
pessoa de cada unidade) pela tela **Usuários** — ela cria a conta de login e o
perfil de uma vez, sem precisar voltar ao painel do Firebase para o dia a dia.

### Deploy

```bash
npm run build
firebase deploy
```

Publica o build (`dist/`) no Firebase Hosting e as regras/índices do Firestore
juntos. Pra publicar só o site: `firebase deploy --only hosting`.

## Acesso por unidade

Cada vale carrega o campo `unidade` (coluna **UNB** da planilha da Ambev, ex.
"CRBS S/A – CDD Petropolis") — **não confundir com a unidade/filial do LOG20**.
Um login com perfil "Unidade" só lê/edita vales da própria unidade; isso é
garantido nas Regras de Segurança do Firestore (`firestore.rules`), não só na
tela. Admin vê tudo.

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

## Prazo no Promax

Cada unidade da Ambev dá um prazo (em dias corridos, a partir da Emissão do
vale) pra tratar no Promax antes do vale aprovar sozinho e faturar a
transportadora — cadastrado manualmente na aba "Prazos por Unidade" dentro de
Importação (não vem de planilha nenhuma). A tabela de Gestão de Vales mostra um
marcador (dias restantes → "Amanhã" → "Hoje" → "Vencido") ao lado do vale — ver
[src/lib/prazo.ts](src/lib/prazo.ts).

## Escala e cota gratuita

O Firestore no plano gratuito (Spark) cobra por **leitura/escrita por dia**, não
por volume total guardado (armazenamento não costuma ser o limite — mesmo
dezenas de milhares de vales ocupam pouco espaço). *(Confira os números atuais
na página oficial de preços do Firebase — mudam de vez em quando; na época
desta migração eram por volta de 50 mil leituras e 20 mil escritas/dia.)*

O que mais custa leitura aqui é abrir a tela de Gestão de Vales — ela carrega
os vales relevantes pro navegador e só depois agrupa/pagina ali (o Firestore não
tem `GROUP BY`). Duas coisas já reduzem isso bastante:

- **A busca já vem restrita à unidade de quem está logado** (não é só filtro
  de tela — ver Regras de Segurança acima).
- **Por padrão só carrega os casos ainda em aberto** (Pendente/Em Análise) —
  o histórico já tratado só é lido quando alguém clica em "Ver histórico
  completo". Isso é feito na própria consulta ao Firestore (`where status in
  [...]`), não só escondendo linha na tela.
- **"Ver histórico completo" abre com o mês corrente preenchido**, não sem
  limite nenhum de período — bate com o jeito que o time realmente usa isso
  (conferir o que compôs um título ao fechar o mês). O período (De/Até)
  também vira restrição direto na consulta, ajustável pra ver outro mês.
- **Filtrar por Título ignora esses dois** de propósito — é uma busca
  específica (achar o que compõe um boleto já fechado, que quase sempre está
  fora do "em aberto" e pode ser de um mês anterior), então consulta só pelos
  títulos escolhidos, não pelo período/status. Ver `fetchMapasResumo` em
  [src/hooks/useVales.ts](src/hooks/useVales.ts) pra a ordem de prioridade
  completa (título → período → em aberto → tudo).
- A lista de títulos do filtro (funil na coluna Título) é escopada pela
  unidade e buscada só 1x por carregamento de página, não a cada clique.

Se o volume crescer muito mesmo assim (bem mais que ~5 mil vales/mês somando
todas as unidades), o próximo passo natural é uma coleção pré-agregada por
mapa (resumo já pronto, sem precisar reler item por item) com paginação de
verdade no servidor (`orderBy`+`startAfter` em vez de carregar tudo e paginar
no navegador) — ainda não foi feito porque não é necessário na escala atual.

## Próximos passos (em aberto)

- Dashboard/relatórios sobre os vales.
- Filtros adicionais na Gestão de Vales (Item Tipo, Ação Transportadora, Ação 1º Nível).
- Exportação da grade filtrada para xlsx (o painel_multas já tem um exemplo disso).
