import express from 'express'
import cookieParser from 'cookie-parser'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import './db.js' // abre a conexão/garante o schema antes de qualquer rota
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
// Padrão do Express é 100kb — pequeno demais pra importação em massa (planilha
// de vales ou de colaboradores de uma unidade grande, tipo Praia Grande,
// facilmente passa disso e dava "request entity too large").
app.use(express.json({ limit: '50mb' }))
app.use(cookieParser())

app.get('/api/health', (_req, res) => res.json({ ok: true }))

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
// Processo único, porta única (ver plano — evita CORS e evita precisar
// liberar 2 portas no Tailscale). Em dev, o front roda separado (porta do
// Vite) com proxy de /api pra aqui — ver vite.config.ts.
const distDir = path.join(__dirname, '..', '..', 'dist')
app.use(express.static(distDir))
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next()
  res.sendFile(path.join(distDir, 'index.html'))
})

// Handler de erro central — qualquer rota que dê `throw` cai aqui em vez de
// derrubar o processo (Express 4 não captura rejeição de Promise sozinho,
// então toda rota async abaixo usa o wrapper `rota()` de lib/rota.ts).
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err)
  const status = (err as { status?: number })?.status ?? 500
  const message = err instanceof Error ? err.message : 'Erro interno'
  res.status(status).json({ error: message })
})

const port = Number(process.env.PORT ?? 3001)
app.listen(port, () => console.log(`[server] ouvindo em http://localhost:${port}`))
