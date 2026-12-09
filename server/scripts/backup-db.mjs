// Gera uma "foto" consistente do banco (VACUUM INTO — seguro mesmo com o
// serviço rodando, diferente de copiar o arquivo .sqlite direto, que pode
// pegar um estado incompleto por causa do modo WAL) e apaga backups mais
// antigos que N dias. Puro Node (sem dependência nenhuma, nem tsx) — pra
// não depender de nada além do node.exe já instalado pra rodar via Tarefa
// Agendada do Windows (ver install-backup-task.ps1).
//
// Uso: node backup-db.mjs [caminhoDoBanco] [pastaDeBackup] [diasParaManter]
// Sem argumentos, usa os caminhos padrão do install-service.ps1.
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'

const dbPath = process.argv[2] ?? 'C:\\gestao-vales\\data\\gestao_vales.sqlite'
const backupDir = process.argv[3] ?? 'C:\\gestao-vales\\backups'
const diasParaManter = Number(process.argv[4] ?? 14)

fs.mkdirSync(backupDir, { recursive: true })

const hoje = new Date().toISOString().slice(0, 10) // YYYY-MM-DD
const destino = path.join(backupDir, `gestao_vales_${hoje}.sqlite`)
if (fs.existsSync(destino)) fs.rmSync(destino) // VACUUM INTO exige que não exista ainda (roda 2x no mesmo dia = sobrescreve)

const db = new DatabaseSync(dbPath, { readOnly: true })
db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`)
db.close()
console.log(`[backup] snapshot criado em ${destino}`)

const limite = Date.now() - diasParaManter * 86400000
for (const arquivo of fs.readdirSync(backupDir)) {
  const caminho = path.join(backupDir, arquivo)
  if (fs.statSync(caminho).mtimeMs < limite) {
    fs.rmSync(caminho)
    console.log(`[backup] removido (mais de ${diasParaManter} dias): ${arquivo}`)
  }
}
