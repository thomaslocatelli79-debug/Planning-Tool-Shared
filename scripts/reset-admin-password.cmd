@echo off
setlocal EnableExtensions
cd /d "%~dp0.."

echo ============================================
echo  Reset password Admin - Planning Tool
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo ERRORE: Node.js non trovato nel PATH.
  echo Installa Node.js LTS e riprova.
  exit /b 1
)

if not exist ".env" (
  echo ERRORE: file .env mancante nella cartella applicazione.
  exit /b 1
)

if not exist "node_modules\tsx\dist\cli.mjs" (
  echo ERRORE: dipendenze mancanti. Esegui: npm.cmd install
  exit /b 1
)

if not exist "node_modules\@prisma\client" (
  echo ERRORE: Prisma client mancante. Esegui: npx.cmd prisma generate
  exit /b 1
)

node "node_modules\tsx\dist\cli.mjs" "scripts\reset-admin-password.ts" %*
set "EXITCODE=%ERRORLEVEL%"
echo.
if not "%EXITCODE%"=="0" (
  echo Operazione terminata con errore.
  exit /b %EXITCODE%
)
exit /b 0
