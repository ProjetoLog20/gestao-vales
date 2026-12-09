# -- Instala o Gestao de Vales como Tarefa Agendada que roda ao ligar o PC --
#
# Alternativa ao install-service.ps1 (que depende de baixar o NSSM de um
# site externo). Essa versao usa so o Agendador de Tarefas do Windows, que
# ja vem instalado - nao depende de internet nem de nenhum programa externo.
#
# O QUE ESSE SCRIPT FAZ:
#   1. Cria a pasta onde o banco de dados vai morar (fora da pasta do app).
#   2. Registra uma Tarefa Agendada chamada "GestaoVales" que roda o sistema
#      assim que o Windows liga (mesmo sem ninguem logado), e reinicia
#      sozinha se o processo cair.
#   3. Inicia a tarefa na hora, sem precisar reiniciar o servidor.
#
# ANTES DE RODAR, confirme que voce ja copiou o projeto pra essa estrutura
# no servidor:
#
#   C:\gestao-vales\app\dist\        <- build do front
#   C:\gestao-vales\app\server\      <- pasta server inteira (com dist/, node_modules/, package.json)
#
# COMO RODAR: PowerShell "Como Administrador" no servidor:
#   powershell -ExecutionPolicy Bypass -File C:\gestao-vales\app\server\scripts\install-service-task.ps1

$ErrorActionPreference = 'Stop'

$AppDir     = 'C:\gestao-vales\app'
$DataDir    = 'C:\gestao-vales\data'
$BatPath    = 'C:\gestao-vales\app\server\scripts\start-gestao-vales.bat'
$TaskName   = 'GestaoVales'
$Port       = 3001

Write-Host "`n== 1/3: Conferindo se o Node.js esta instalado ==" -ForegroundColor Cyan
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Host "Node.js nao encontrado. Instale primeiro (winget install OpenJS.NodeJS.LTS), abra um PowerShell novo e rode este script de novo." -ForegroundColor Red
    exit 1
}
Write-Host "Node encontrado em: $($node.Source)"

Write-Host "`n== 2/3: Criando a pasta de dados (fora da pasta do app) ==" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
Write-Host "Pasta de dados: $DataDir"

if (-not (Test-Path $BatPath)) {
    Write-Host "Nao encontrei $BatPath - confirme que copiou a pasta server\scripts inteira." -ForegroundColor Red
    exit 1
}

Write-Host "`n== 3/3: Registrando a tarefa agendada ==" -ForegroundColor Cyan
$action    = New-ScheduledTaskAction -Execute $BatPath
$trigger   = New-ScheduledTaskTrigger -AtStartup
$settings  = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopOnIdleEnd -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null
Start-ScheduledTask -TaskName $TaskName

Start-Sleep -Seconds 3
Write-Host "`n== Verificando se subiu ==" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "http://localhost:$Port/api/health" -UseBasicParsing -TimeoutSec 5
    Write-Host "OK! Resposta: $($resp.Content)" -ForegroundColor Green
} catch {
    Write-Host "Nao respondeu ainda. Olha o log de erro em: $DataDir\service-err.log" -ForegroundColor Yellow
}

Write-Host "`nPronto. A tarefa '$TaskName' esta registrada e vai iniciar sozinha toda vez que o Windows ligar." -ForegroundColor Green
Write-Host "Pra ver status:    Get-ScheduledTask -TaskName $TaskName"
Write-Host "Pra reiniciar:     Stop-ScheduledTask -TaskName $TaskName; Start-ScheduledTask -TaskName $TaskName"
Write-Host "Pra ver logs:      Get-Content '$DataDir\service-err.log' -Tail 50"
