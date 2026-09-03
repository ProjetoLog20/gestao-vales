# Gestão de Vales

Layout, login e menu reaproveitados do `painel_multas` (React + Vite + TypeScript
+ Tailwind + Radix UI). Duas telas por enquanto: **Importação** e **Gestão de Vales**.

## Rodando

```bash
npm install
npm run dev
```

Abre em `http://localhost:5173`.

## Login

Não há backend ainda (ver seção abaixo), então o login é local a este navegador.
Usuário admin criado automaticamente no primeiro acesso:

- **E-mail:** `corpcustoslog20@gmail.com`
- **Senha:** `troque123`

Troque a senha editando `DEFAULT_PASSWORD` em [src/lib/local-auth.ts](src/lib/local-auth.ts)
e limpando o localStorage do navegador (não existe tela de admin de usuários ainda).

## Importação

Aceita `.xlsx` ou `.csv` no formato de `modelo 02.12.02.01.xlsx`. As colunas são
lidas **pelo nome do cabeçalho** (não pela posição), então a planilha pode mudar
de ordem/quantidade de colunas entre exportações sem quebrar o import — ver
[src/lib/constants.ts](src/lib/constants.ts) (`VALE_COL`) e
[src/lib/xlsx-parser.ts](src/lib/xlsx-parser.ts).

Colunas importadas, nessa ordem: Vale, Data, Mapa, Placa (coluna "Veículo" na
planilha), Motorista, Ajudante ×2 (as duas colunas "Ajudante" da planilha — a
2ª costuma vir vazia), Valor, Item Tipo, Qtde Saída, Qtde Retorno, Item, Ação
Transportadora, Ação 1º Nível, Título.

**Nota sobre encoding:** os *cabeçalhos* dessa planilha vêm gravados com uma
codificação corrompida pelo sistema de origem (ex.: "Veículo" salvo como
"VeÝculo", "Ação" como "AþÒo") — mas os *valores* das células já vêm em UTF-8
correto. Por isso o parser compara cabeçalhos ignorando acentos/símbolos (funciona
nos dois casos) e não mexe nos valores das células. Se um cabeçalho não for
encontrado, a tela mostra qual coluna está faltando.

## Onde os dados ficam guardados (importante)

**Não há backend por enquanto.** Login e vales importados ficam salvos só no
IndexedDB/localStorage deste navegador, neste computador — se limpar os dados do
navegador, perde tudo, e não dá pra acessar de outro PC.

Isso foi decisão consciente: o painel_multas já usa Supabase, e um segundo
projeto grande no mesmo plano gratuito estouraria a cota. A camada de dados fica
isolada em [src/lib/db.ts](src/lib/db.ts) (vales/importações) e
[src/lib/local-auth.ts](src/lib/local-auth.ts) (login) exatamente para poder
trocar por um backend de verdade depois sem reescrever as telas — só essas duas
peças mudam.

Quando for hora de evoluir para algo acessível de vários lugares, sem depender
do Supabase já usado no painel_multas, as opções mais diretas:

- **Neon** ou **Railway** — Postgres gerenciado, tier gratuito separado do Supabase.
- **Turso** — SQLite distribuído, tier gratuito generoso, bom p/ apps menores.
- Backend próprio (Node/Express ou FastAPI) + Postgres/SQLite, em qualquer host
  (Render, Fly.io, VPS) — mais trabalho, mas sem depender de nenhuma plataforma.

## Próximos passos (em aberto)

- Tela de administração de usuários (hoje só existe o admin seedado).
- Dashboard/relatórios sobre os vales.
- Filtros adicionais na Gestão de Vales (Item Tipo, Ação Transportadora, Ação 1º Nível).
- Exportação da grade filtrada para xlsx (o painel_multas já tem um exemplo disso).
