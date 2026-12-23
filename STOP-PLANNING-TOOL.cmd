@echo off
setlocal EnableExtensions
cd /d "%~dp0"

REM Stop only Planning Tool (official process). Does not kill unrelated apps.
REM Supports: STOP-PLANNING-TOOL.cmd [/nopause]

set "ROOT=%CD%"
set "NOPAUSE=0"
if /I "%~1"=="/nopause" set "NOPAUSE=1"

where powershell >nul 2>&1
if errorlevel 1 (
  echo PowerShell non trovato.
  if "%NOPAUSE%"=="1" exit /b 1
  pause
  exit /b 1
)

if "%NOPAUSE%"=="1" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\one-click-stop-local.ps1" -Root "%ROOT%" -NoPause
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\one-click-stop-local.ps1" -Root "%ROOT%"
)

exit /b %ERRORLEVEL%
