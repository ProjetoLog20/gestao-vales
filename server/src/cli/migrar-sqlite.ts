// Copia os dados de um arquivo SQLite (o banco antigo do servidor Windows, ou
// um backup dele) para o PostgreSQL de DATABASE_URL. Roda uma vez, na troca
// de banco.
//
// Uso (com DATABASE_URL definida):
//   node dist/cli/migrar-sqlite.js <arquivo.sqlite> [--substituir]
//
// - O arquivo SQLite é aberto só para leitura: nada muda nele.
// - Por segurança, recusa se o PostgreSQL já tiver dados. --substituir apaga
//   tudo o que houver no PostgreSQL antes de copiar.
// - Tudo acontece numa transação: se der erro no meio, o PostgreSQL fica
//   como estava.
// - Sessões de login não são copiadas: todos entram de novo uma vez.
// - No fim confere, tabela por tabela, se as quantidades batem, e o valor
//   total dos vales.
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { pool, iniciarBanco, transacao, type Consulta } from '../db.js'

// Ordem respeita as chaves estrangeiras.
const TABELAS = [
  'unidades',
  'usuarios',
  'usuario_unidades',
  'importacoes',
  'vales',
  'tratativas',
  'colaboradores',
  'prazos',
  'freteiros',
  'abonos_futuros',
  'abono_futuro_recuperacoes',
  'notas_debito',
] as const

// Tabelas com id numérico gerado pelo banco: depois de copiar com os ids
// originais, o próximo id precisa continuar depois do maior.
const COM_IDENTITY = ['importacoes', 'vales', 'tratativas', 'abonos_futuros', 'abono_futuro_recuperacoes']

const MAX_PARAMS = 60000

const args = process.argv.slice(2)
const arquivo = args.find(a => !a.startsWith('--'))
const substituir = args.includes('--substituir')

if (!arquivo) {
  console.error('Uso: node dist/cli/migrar-sqlite.js <arquivo.sqlite> [--substituir]')
  process.exit(1)
}
if (!fs.existsSync(arquivo)) {
  console.error(`Arquivo não encontrado: ${arquivo}`)
  process.exit(1)
}

type Linha = Record<string, unknown>

const sqlite = new DatabaseSync(arquivo, { readOnly: true })

function tabelaExisteNoSqlite(tabela: string): boolean {
  return sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(tabela) != null
}

function colunasSqlite(tabela: string): string[] {
  return (sqlite.prepare(`PRAGMA table_info("${tabela}")`).all() as { name: string }[]).map(c => c.name)
}

async function colunasPg(t: Consulta, tabela: string): Promise<string[]> {
  const rows = await t.all<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = ? ORDER BY ordinal_position`, tabela)
  return rows.map(r => r.column_name)
}

async function inserir(t: Consulta, tabela: string, colunas: string[], linhas: Linha[]): Promise<void> {
  if (linhas.length === 0) return
  const porLote = Math.max(1, Math.floor(MAX_PARAMS / colunas.length))
  const marcador = `(${colunas.map(() => '?').join(',')})`
  for (let i = 0; i < linhas.length; i += porLote) {
    const lote = linhas.slice(i, i + porLote)
    const valores = lote.flatMap(l => colunas.map(c => {
      const v = l[c]
      if (v === undefined || v === null) return null
      if (typeof v === 'bigint') return Number(v)
      if (typeof v === 'number' || typeof v === 'string') return v
      return String(v)
    }))
    await t.run(`INSERT INTO ${tabela} (${colunas.join(', ')}) VALUES ${lote.map(() => marcador).join(',')}`, ...valores)
  }
}

// Bancos antigos guardavam uma única unidade em usuarios.unidade (antes da
// tabela usuario_unidades existir).
function unidadesLegadas(): Linha[] {
  if (!colunasSqlite('usuarios').includes('unidade')) return []
  return sqlite.prepare("SELECT id AS usuario_id, unidade FROM usuarios WHERE unidade IS NOT NULL AND unidade != ''").all() as Linha[]
}

async function main(): Promise<void> {
  await iniciarBanco()

  const contagens = await transacao(async t => {
    const jaTem: string[] = []
    for (const tabela of TABELAS) {
      const r = await t.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabela}`)
      if ((r?.n ?? 0) > 0) jaTem.push(`${tabela} (${r!.n})`)
    }
    if (jaTem.length > 0) {
      if (!substituir) {
        throw new Error(`O PostgreSQL já tem dados: ${jaTem.join(', ')}. ` +
          'Rode de novo com --substituir para apagar tudo no PostgreSQL e copiar do SQLite.')
      }
      console.log(`Apagando os dados atuais do PostgreSQL: ${jaTem.join(', ')}`)
      await t.run(`TRUNCATE ${[...TABELAS, 'sessions'].join(', ')} RESTART IDENTITY CASCADE`)
    }

    const resultado: { tabela: string; sqlite: number; copiadas: number }[] = []
    for (const tabela of TABELAS) {
      let linhas: Linha[] = []
      let colunas: string[] = []
      const destino = await colunasPg(t, tabela)

      if (tabelaExisteNoSqlite(tabela)) {
        const origem = new Set(colunasSqlite(tabela))
        colunas = destino.filter(c => origem.has(c))
        const ignoradas = [...origem].filter(c => !destino.includes(c))
        if (ignoradas.length > 0) console.log(`  ${tabela}: colunas antigas não copiadas: ${ignoradas.join(', ')}`)
        linhas = sqlite.prepare(`SELECT ${colunas.map(c => `"${c}"`).join(', ')} FROM "${tabela}"`).all() as Linha[]
      }
      if (tabela === 'usuario_unidades' && linhas.length === 0) {
        linhas = unidadesLegadas()
        colunas = ['usuario_id', 'unidade']
      }

      await inserir(t, tabela, colunas, linhas)
      if (COM_IDENTITY.includes(tabela)) {
        await t.run(`SELECT setval(pg_get_serial_sequence('${tabela}', 'id'), COALESCE((SELECT MAX(id) FROM ${tabela}), 0) + 1, false)`)
      }
      const r = await t.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabela}`)
      resultado.push({ tabela, sqlite: linhas.length, copiadas: r?.n ?? 0 })
    }

    // Conferência dentro da transação: se algo não bater, nada fica gravado.
    const divergentes = resultado.filter(r => r.sqlite !== r.copiadas)
    if (divergentes.length > 0) {
      throw new Error(`Quantidades não batem: ${divergentes.map(d => `${d.tabela} ${d.sqlite}→${d.copiadas}`).join(', ')}`)
    }
    if (tabelaExisteNoSqlite('vales')) {
      const somaSqlite = (sqlite.prepare('SELECT COALESCE(SUM(valor), 0) AS s FROM vales').get() as { s: number }).s
      const somaPg = (await t.get<{ s: number }>('SELECT COALESCE(SUM(valor), 0) AS s FROM vales'))!.s
      if (Math.abs(somaSqlite - somaPg) > 0.005) throw new Error(`Valor total dos vales não bate: ${somaSqlite} x ${somaPg}`)
      console.log(`Valor total dos vales confere: ${somaPg.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`)
    }
    return resultado
  })

  console.log('\nTabela                      SQLite  PostgreSQL')
  for (const c of contagens) console.log(`${c.tabela.padEnd(26)} ${String(c.sqlite).padStart(7)} ${String(c.copiadas).padStart(11)}`)
  console.log('\nMigração concluída. Todos precisam entrar de novo (as sessões não são copiadas).')
}

try {
  await main()
} catch (err) {
  console.error(`\nMigração cancelada, nada foi gravado no PostgreSQL.\n${err instanceof Error ? err.message : err}`)
  process.exitCode = 1
} finally {
  sqlite.close()
  await pool.end()
}
