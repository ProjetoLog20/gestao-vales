import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    // Em dev o backend roda separado (server/, porta própria) — o proxy
    // deixa o front sempre chamar caminho relativo (/api/...), igual em
    // produção (mesmo processo/porta servindo os dois, ver server/src/index.ts).
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
