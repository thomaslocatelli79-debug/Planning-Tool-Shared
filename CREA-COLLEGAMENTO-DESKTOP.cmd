@echo off
setlocal EnableExtensions
cd /d "%~dp0"

REM Optional: create Desktop shortcuts (no Administrator required).

set "ROOT=%CD%"

where powershell >nul 2>&1
if errorlevel 1 (
  echo PowerShell non trovato.
  pause
  exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\create-one-click-shortcuts.ps1" -Root "%ROOT%" -NoPause
set "RC=%ERRORLEVEL%"
echo.
pause
exit /b %RC%
