# -- Instala o Gestao de Vales como servico do Windows (via NSSM) ----------
#
# O QUE ESSE SCRIPT FAZ (nessa ordem):
#   1. Baixa o NSSM (programinha que transforma "node.exe rodando nosso
#      sistema" num servico do Windows de verdade).
#   2. Cria a pasta onde o banco de dados vai morar (FORA da pasta do app,
#      de proposito - assim, quando voce atualizar o codigo depois, nunca
#      corre risco de sobrescrever o banco real).
#   3. Registra e inicia o servico.
#
# ANTES DE RODAR, confirme que voce ja copiou o projeto pra essa estrutura
# no servidor (copiar a pasta `dist` da raiz e a pasta `server` inteira,
# como ja vinhamos falando):
#
#   C:\gestao-vales\app\dist\        <- build do front
#   C:\gestao-vales\app\server\      <- pasta server inteira (com dist/, node_modules/, package.json)
#
# COMO RODAR: abra o PowerShell "Como Administrador" nesse servidor (botao
# direito no icone do PowerShell > Executar como administrador) e rode:
#
#   powershell -ExecutionPolicy Bypass -File C:\gestao-vales\app\server\scripts\install-service.ps1
#
# Se der algum erro, me manda a mensagem exata que eu te ajudo a resolver.

$ErrorActionPreference = 'Stop'

$AppDir     = 'C:\gestao-vales\app'
$DataDir    = 'C:\gestao-vales\data'
$NssmDir    = 'C:\gestao-vales\nssm'
$ServiceName = 'GestaoVales'
$Port       = 3001

Write-Host "`n== 1/4: Conferindo se o Node.js esta instalado ==" -ForegroundColor Cyan
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Host "Node.js nao encontrado. Instale primeiro (winget install OpenJS.NodeJS.LTS), abra um PowerShell novo e rode este script de novo." -ForegroundColor Red
    exit 1
}
$nodePath = $node.Source
Write-Host "Node encontrado em: $nodePath"

Write-Host "`n== 2/4: Criando a pasta de dados (fora da pasta do app) ==" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
Write-Host "Pasta de dados: $DataDir"

Write-Host "`n== 3/4: Baixando e preparando o NSSM ==" -ForegroundColor Cyan
if (-not (Test-Path "$NssmDir\nssm.exe")) {
    New-Item -ItemType Directory -Force -Path $NssmDir | Out-Null
    $zipPath = "$env:TEMP\nssm.zip"
    Invoke-WebRequest -Uri 'https://nssm.cc/release/nssm-2.24.zip' -OutFile $zipPath
    $extractDir = "$env:TEMP\nssm-extract"
    Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force
    Copy-Item "$extractDir\nssm-2.24\win64\nssm.exe" "$NssmDir\nssm.exe" -Force
    Remove-Item $zipPath, $extractDir -Recurse -Force
}
$nssm = "$NssmDir\nssm.exe"
Write-Host "NSSM pronto em: $nssm"

Write-Host "`n== 4/4: Registrando o servico ==" -ForegroundColor Cyan
# Se o servico ja existir de uma instalacao anterior, remove antes de recriar
$existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($existing) {
    Write-Host "Servico ja existia - parando e removendo pra reinstalar limpo."
    & $nssm stop $ServiceName
    & $nssm remove $ServiceName confirm
}

& $nssm install $ServiceName $nodePath
& $nssm set $ServiceName AppParameters "$AppDir\server\dist\index.js"
& $nssm set $ServiceName AppDirectory "$AppDir\server"
& $nssm set $ServiceName AppEnvironmentExtra "PORT=$Port`nDB_PATH=$DataDir\gestao_vales.sqlite"
& $nssm set $ServiceName DisplayName "Gestao de Vales"
& $nssm set $ServiceName Description "Sistema de gestao de vales (LOG20) - Node + Express + SQLite"
& $nssm set $ServiceName Start SERVICE_AUTO_START
& $nssm set $ServiceName AppStdout "$DataDir\service-out.log"
& $nssm set $ServiceName AppStderr "$DataDir\service-err.log"

& $nssm start $ServiceName

Start-Sleep -Seconds 2
Write-Host "`n== Verificando se subiu ==" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "http://localhost:$Port/api/health" -UseBasicParsing -TimeoutSec 5
    Write-Host "OK! Resposta: $($resp.Content)" -ForegroundColor Green
} catch {
    Write-Host "Nao respondeu ainda. Olha o log de erro em: $DataDir\service-err.log" -ForegroundColor Yellow
}

Write-Host "`nPronto. O servico '$ServiceName' esta instalado e configurado pra iniciar sozinho com o Windows." -ForegroundColor Green
Write-Host "Pra ver status:   Get-Service $ServiceName"
Write-Host "Pra reiniciar:    Restart-Service $ServiceName"
Write-Host "Pra ver logs:     Get-Content '$DataDir\service-err.log' -Tail 50"
