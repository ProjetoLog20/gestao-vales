@echo off
set PORT=3001
set DB_PATH=C:\gestao-vales\data\gestao_vales.sqlite
cd /d C:\gestao-vales\app\server
node dist\index.js >> C:\gestao-vales\data\service-out.log 2>> C:\gestao-vales\data\service-err.log
