#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
echo "=== Visual Board - Servidor Local de Captura ==="
if [ ! -d "node_modules" ]; then
  echo "Instalando dependencias..."
  npm install
fi
echo "Garantindo Chromium do Playwright..."
npx playwright install chromium
echo "Iniciando servidor de captura em http://localhost:5174 ..."
echo "Mantenha este terminal aberto enquanto capturar funis em https://visual-board.pages.dev"
node server/capture-server.mjs
