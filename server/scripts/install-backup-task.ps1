# -- Agenda o backup diario do banco (Tarefa Agendada do Windows) ----------
#
# Cria uma Tarefa Agendada que roda todo dia as 02:00 (madrugada, horario de
# menos uso) e chama scripts/backup-db.mjs, que gera uma foto consistente
# do banco em C:\gestao-vales\backups\ e apaga sozinho as fotos com mais de
# 14 dias. Roda como SYSTEM, entao funciona mesmo sem ninguem logado no
# servidor.
#
# COMO RODAR: PowerShell "Como Administrador" no servidor:
#   powershell -ExecutionPolicy Bypass -File C:\gestao-vales\app\server\scripts\install-backup-task.ps1

$ErrorActionPreference = 'Stop'

$NodePath   = (Get-Command node.exe).Source
$ScriptPath = 'C:\gestao-vales\app\server\scripts\backup-db.mjs'
$DbPath     = 'C:\gestao-vales\data\gestao_vales.sqlite'
$BackupDir  = 'C:\gestao-vales\backups'
$DiasManter = 14
$TaskName   = 'GestaoValesBackupDiario'
$Hora       = '02:00'

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$argumentos = "`"$ScriptPath`" `"$DbPath`" `"$BackupDir`" $DiasManter"
$action   = New-ScheduledTaskAction -Execute $NodePath -Argument $argumentos
$trigger  = New-ScheduledTaskTrigger -Daily -At $Hora
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopOnIdleEnd -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null

Write-Host "Tarefa '$TaskName' criada - roda todo dia as $Hora." -ForegroundColor Green
Write-Host "Backups ficam em: $BackupDir (guarda os ultimos $DiasManter dias)"
Write-Host "`nPra testar agora, sem esperar ate de madrugada:"
Write-Host "  Start-ScheduledTask -TaskName $TaskName"
Write-Host "  Get-ChildItem $BackupDir"
