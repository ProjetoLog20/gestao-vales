import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import { SCHEMA_SQL } from './schema.js'

// ── Conexão SQLite (node:sqlite embutido — ver plano de migração) ──────────
// DB_PATH é o único jeito de apontar pra fora da pasta de deploy em
// produção (ver seção "Deploy" do plano) — sem isso, cai num arquivo local
// de dev (gitignored) pra não precisar de nada configurado pra rodar aqui.
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbPath = process.env.DB_PATH ?? path.join(__dirname, '..', 'data', 'dev.sqlite')
fs.mkdirSync(path.dirname(dbPath), { recursive: true })

export const db = new DatabaseSync(dbPath)
db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA foreign_keys = ON')
db.exec(SCHEMA_SQL)

// Migração mínima: ainda não existe deploy real nem sistema de migração (ver
// plano) — `CREATE TABLE IF NOT EXISTS` acima não altera uma tabela que já
// existe, então colunas novas numa tabela antiga têm que ser adicionadas à
// mão aqui, uma vez, checando se já existem (idempotente).
function colunaExiste(tabela: string, coluna: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${tabela})`).all() as { name: string }[]
  return cols.some(c => c.name === coluna)
}
if (!colunaExiste('vales', 'lancado_ginfo')) {
  db.exec('ALTER TABLE vales ADD COLUMN lancado_ginfo INTEGER NOT NULL DEFAULT 0')
  db.exec('ALTER TABLE vales ADD COLUMN lancado_ginfo_em TEXT')
  console.log('[db] migração: colunas lancado_ginfo/lancado_ginfo_em adicionadas em vales')
}
if (!colunaExiste('vales', 'data_vencimento')) {
  db.exec('ALTER TABLE vales ADD COLUMN data_vencimento TEXT')
  console.log('[db] migração: coluna data_vencimento adicionada em vales')
}
// Vencimento manual era um experimento de uma versão anterior — substituído
// por vales.data_vencimento (vem da própria planilha da Ambev). Remove a
// coluna órfã se ela ainda existir de uma versão anterior deste arquivo.
if (colunaExiste('notas_debito', 'vencimento')) {
  db.exec('ALTER TABLE notas_debito DROP COLUMN vencimento')
  console.log('[db] migração: coluna vencimento (manual) removida de notas_debito')
}
// Colaboradores/Freteiros viram dado por unidade (eram compartilhados entre
// todas antes) — coluna nova fica NULL nos registros já existentes, que só
// o admin continua enxergando até reimportar/recadastrar vinculado a uma
// unidade (ver routes/colaboradores.ts e routes/freteiros.ts).
if (!colunaExiste('colaboradores', 'unidade')) {
  db.exec('ALTER TABLE colaboradores ADD COLUMN unidade TEXT')
  console.log('[db] migração: coluna unidade adicionada em colaboradores')
}
if (!colunaExiste('freteiros', 'unidade')) {
  db.exec('ALTER TABLE freteiros ADD COLUMN unidade TEXT')
  console.log('[db] migração: coluna unidade adicionada em freteiros')
}
if (!colunaExiste('vales', 'observacao_manual')) {
  db.exec('ALTER TABLE vales ADD COLUMN observacao_manual TEXT')
  console.log('[db] migração: coluna observacao_manual adicionada em vales')
}
if (!colunaExiste('vales', 'justificativa_tp')) {
  db.exec('ALTER TABLE vales ADD COLUMN justificativa_tp TEXT')
  db.exec('ALTER TABLE vales ADD COLUMN justificativa_ambev TEXT')
  console.log('[db] migração: colunas justificativa_tp/justificativa_ambev adicionadas em vales')
}
// Usuário passa a poder ter MÚLTIPLAS unidades liberadas (era só 1, coluna
// `usuarios.unidade`) — migra o valor único de cada usuário pra uma linha
// em usuario_unidades (tabela já criada por SCHEMA_SQL acima, idempotente)
// antes de remover a coluna antiga.
if (colunaExiste('usuarios', 'unidade')) {
  const comUnidade = db.prepare("SELECT id, unidade FROM usuarios WHERE unidade IS NOT NULL AND unidade != ''")
    .all() as { id: string; unidade: string }[]
  const inserirUnidade = db.prepare('INSERT OR IGNORE INTO usuario_unidades (usuario_id, unidade) VALUES (?, ?)')
  for (const u of comUnidade) inserirUnidade.run(u.id, u.unidade)
  db.exec('ALTER TABLE usuarios DROP COLUMN unidade')
  console.log(`[db] migração: ${comUnidade.length} usuário(s) migrado(s) pra usuario_unidades; coluna unidade removida de usuarios`)
}
// Fora dos `if` acima de propósito: a coluna já existe tanto numa base nova
// (vem do schema.ts) quanto numa que acabou de ser migrada agora mesmo —
// index precisa existir nos dois casos, e `IF NOT EXISTS` torna isso seguro
// de repetir toda vez que o servidor sobe.
db.exec('CREATE INDEX IF NOT EXISTS idx_colaboradores_unidade ON colaboradores(unidade)')
db.exec('CREATE INDEX IF NOT EXISTS idx_freteiros_unidade ON freteiros(unidade)')

console.log(`[db] SQLite aberto em ${dbPath}`)
