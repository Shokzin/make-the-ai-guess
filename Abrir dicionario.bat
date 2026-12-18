@echo off
chcp 65001 >nul
title Dicionario ao contrario - deixe esta janela aberta
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando dependencias, so na primeira vez...
  call npm install || (echo Erro ao instalar. & pause & exit /b 1)
)
call npx vite --open --port 5199
pause
