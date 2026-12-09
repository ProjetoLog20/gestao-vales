import pg from 'pg'
import { SCHEMA_SQL } from './schema.js'

// ── Conexão PostgreSQL ──────────────────────────────────────────────────────
// Dois jeitos de informar o banco:
//  1. DATABASE_URL (ex.: postgres://usuario:senha@servidor:5432/banco) — se
//     preenchida, vale ela;
//  2. em partes: DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD e DB_SSLMODE.
//     É assim que o Portal LOG20 preenche sozinho o banco do servidor
//     ("Usar o banco do servidor").
const databaseUrl = process.env.DATABASE_URL
const dbHost = process.env.DB_HOST
if (!databaseUrl && !dbHost) {
  console.error('[db] Banco não configurado: defina DATABASE_URL ou DB_HOST, DB_NAME, DB_USER e DB_PASSWORD.')
  process.exit(1)
}

// Conexão em partes. DB_SSLMODE: "disable" (padrão, rede interna) ou
// "require" (bancos na nuvem, ex.: Supabase).
function configuracaoPartes(): pg.PoolConfig {
  const sslmode = process.env.DB_SSLMODE || 'disable'
  return {
    host: dbHost,
    port: Number(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: sslmode === 'disable'
      ? false
      : { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' },
  }
}

// COUNT(*) e SUM de inteiros voltam como bigint (int8), que o driver entrega
// como string por padrão. Os volumes aqui cabem folgado num number do JS, e o
// front espera número (igual era no SQLite), então converte na leitura.
pg.types.setTypeParser(pg.types.builtins.INT8, v => Number(v))
pg.types.setTypeParser(pg.types.builtins.NUMERIC, v => Number(v))

// Supabase e outros bancos na nuvem usam certificado de autoridade própria:
// DATABASE_SSL_REJECT_UNAUTHORIZED=false mantém a conexão criptografada sem
// exigir certificado reconhecido. O sslmode da URL tem precedência sobre a
// opção `ssl` no driver, então ele sai da URL nesse caso.
function configuracaoPool(url: string): pg.PoolConfig {
  if (process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false') return { connectionString: url }
  const u = new URL(url)
  const sslmode = u.searchParams.get('sslmode')
  if (sslmode === 'disable') return { connectionString: url }
  u.searchParams.delete('sslmode')
  return { connectionString: u.toString(), ssl: { rejectUnauthorized: false } }
}

export const pool = new pg.Pool({ ...(databaseUrl ? configuracaoPool(databaseUrl) : configuracaoPartes()), max: 10 })
pool.on('error', err => console.error('[db] erro numa conexão ociosa do pool:', err))

type Param = string | number | boolean | null | undefined | string[] | number[]

// As consultas do sistema usam `?` como marcador (herança do SQLite) — vira
// $1, $2... aqui. Nenhuma consulta tem `?` literal dentro de texto.
function paraPg(sql: string): string {
  let i = 0
  return sql.replace(/\?/g, () => `$${++i}`)
}

interface Executor {
  query: (text: string, values?: unknown[]) => Promise<pg.QueryResult>
}

// Mesma "cara" para o pool e para uma transação: all/get/run.
export class Consulta {
  constructor(private readonly executor: Executor) {}

  async all<T = Record<string, unknown>>(sql: string, ...params: Param[]): Promise<T[]> {
    const r = await this.executor.query(paraPg(sql), params)
    return r.rows as T[]
  }

  async get<T = Record<string, unknown>>(sql: string, ...params: Param[]): Promise<T | undefined> {
    const r = await this.executor.query(paraPg(sql), params)
    return r.rows[0] as T | undefined
  }

  // Devolve quantas linhas foram afetadas.
  async run(sql: string, ...params: Param[]): Promise<number> {
    const r = await this.executor.query(paraPg(sql), params)
    return r.rowCount ?? 0
  }
}

export const db = new Consulta(pool)

// Tudo dentro de `fn` roda numa única transação: erro em qualquer ponto
// desfaz tudo (ROLLBACK) e o erro segue para a rota.
export async function transacao<T>(fn: (t: Consulta) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const resultado = await fn(new Consulta(client))
    await client.query('COMMIT')
    return resultado
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

// Cria as tabelas que faltam (idempotente). Roda a cada início do servidor.
// Para colunas novas no futuro: acrescente em SCHEMA_SQL com
// `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...` (também idempotente).
export async function iniciarBanco(): Promise<void> {
  await pool.query(SCHEMA_SQL)
  const { rows } = await pool.query<{ db: string }>('SELECT current_database() AS db')
  console.log(`[db] PostgreSQL conectado (banco ${rows[0].db})`)
}

// Código de erro do PostgreSQL para violação de UNIQUE / PRIMARY KEY.
export function ehViolacaoUnica(err: unknown): boolean {
  return (err as { code?: string })?.code === '23505'
}
