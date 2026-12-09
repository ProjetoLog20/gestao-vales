import express from 'express'
import cookieParser from 'cookie-parser'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { iniciarBanco, pool } from './db.js'
import { authRouter } from './routes/auth.js'
import { valesRouter } from './routes/vales.js'
import { tratativasRouter } from './routes/tratativas.js'
import { colaboradoresRouter } from './routes/colaboradores.js'
import { prazosRouter } from './routes/prazos.js'
import { freteirosRouter } from './routes/freteiros.js'
import { usuariosRouter } from './routes/usuarios.js'
import { abonosFuturosRouter } from './routes/abonosFuturos.js'
import { notasDebitoRouter } from './routes/notasDebito.js'
import { unidadesRouter } from './routes/unidades.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
// Atrás do Caddy (Portal LOG20) ou de outro proxy na rede interna: req.ip
// passa a ser o IP real do navegador (usado no limite de tentativas de
// login). Só confia em proxies de rede local/privada.
app.set('trust proxy', 'loopback, linklocal, uniquelocal')
app.disable('x-powered-by')
// Padrão do Express é 100kb — pequeno demais pra importação em massa (planilha
// de vales ou de colaboradores de uma unidade grande).
app.use(express.json({ limit: '50mb' }))
app.use(cookieParser())

// Saúde: responde ok só se o banco também responder.
app.get('/api/health', (_req, res) => {
  pool.query('SELECT 1')
    .then(() => res.json({ ok: true }))
    .catch(() => res.status(503).json({ ok: false }))
})

app.use('/api/auth', authRouter)
app.use('/api/vales', valesRouter)
app.use('/api/tratativas', tratativasRouter)
app.use('/api/colaboradores', colaboradoresRouter)
app.use('/api/prazos', prazosRouter)
app.use('/api/freteiros', freteirosRouter)
app.use('/api/usuarios', usuariosRouter)
app.use('/api/abonos-futuros', abonosFuturosRouter)
app.use('/api/notas-debito', notasDebitoRouter)
app.use('/api/unidades', unidadesRouter)

// ── Serve o build do front (Vite) ───────────────────────────────────────────
// Processo único, porta única (evita CORS). Em dev, o front roda separado
// (porta do Vite) com proxy de /api pra aqui — ver vite.config.ts.
const distDir = path.join(__dirname, '..', '..', 'dist')
app.use(express.static(distDir))
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next()
  res.sendFile(path.join(distDir, 'index.html'))
})

// Handler de erro central — qualquer rota que dê `throw` cai aqui em vez de
// derrubar o processo (toda rota async usa o wrapper `rota()` de lib/rota.ts).
// Erros esperados (HttpError, 4xx) mostram a mensagem; erro inesperado (5xx)
// vai inteiro para o log e o navegador só recebe "Erro interno", sem
// detalhes do banco.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = (err as { status?: number })?.status ?? 500
  if (status >= 500) {
    console.error(err)
    res.status(status).json({ error: 'Erro interno. Tente de novo; se continuar, avise o administrador.' })
    return
  }
  const message = err instanceof Error ? err.message : 'Requisição inválida.'
  res.status(status).json({ error: message })
})

const port = Number(process.env.PORT ?? 3001)
iniciarBanco()
  .then(() => app.listen(port, () => console.log(`[server] ouvindo em http://localhost:${port}`)))
  .catch(err => {
    console.error('[server] não foi possível preparar o banco:', err)
    process.exit(1)
  })
