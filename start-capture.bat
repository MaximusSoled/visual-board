@echo off
cd /d "%~dp0"
echo === Visual Board - Servidor Local de Captura ===
where node >nul 2>&1
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado. Instale em https://nodejs.org (LTS).
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Instalando dependencias...
  call npm install
)
if not exist "%LOCALAPPDATA%\ms-playwright" (
  echo Instalando Chromium do Playwright...
  call npx playwright install chromium
)
echo Iniciando servidor de captura em http://localhost:5174 ...
echo Mantenha esta janela aberta enquanto capturar funis em https://visual-board.pages.dev
node server/capture-server.mjs
pause
