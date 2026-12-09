# Gestão de Vales — front (Vite/React) + API (Express) num único processo, porta 3001.
# Banco: PostgreSQL em DATABASE_URL (no Portal LOG20, preenchida pelo portal).

# ── Build: compila o front (dist/) e a API (server/dist/) ─────────────────────
FROM node:22-slim AS build
WORKDIR /app

# Dependências primeiro (camada reaproveitada enquanto os package*.json não mudam).
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --no-audit --no-fund

COPY . .
RUN npm run build \
 && cd server && npm run build && npm prune --omit=dev

# ── Execução: só o necessário, sem ferramentas de build ───────────────────────
FROM node:22-slim
ENV NODE_ENV=production \
    PORT=3001
WORKDIR /app

# server/dist/index.js serve o front a partir de /app/dist.
COPY --from=build /app/dist ./dist
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/server/dist ./server/dist

USER node
EXPOSE 3001

# /api/health só responde ok se o banco também responder.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Utilitários (rodar com docker exec, na pasta /app):
#   node server/dist/cli/migrar-sqlite.js <arquivo.sqlite> [--substituir]
#   node server/dist/cli/criar-admin.js <email> <senha> "<nome>"
CMD ["node", "server/dist/index.js"]
