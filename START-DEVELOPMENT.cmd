@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo Planning Tool - modalita' sviluppo
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERRORE: Node.js non trovato.
  pause
  exit /b 1
)

where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo ERRORE: npm.cmd non trovato.
  pause
  exit /b 1
)

if not exist ".env" (
  echo ERRORE: file .env mancante.
  pause
  exit /b 1
)

set "HOSTNAME=127.0.0.1"
set "PORT=3000"

echo Avvio: npm.cmd run dev  ^(http://127.0.0.1:3000^)
echo Chiudi questa finestra per arrestare.
echo.
call npm.cmd run dev
exit /b %ERRORLEVEL%
