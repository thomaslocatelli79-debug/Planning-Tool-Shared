@echo off
setlocal EnableExtensions
cd /d "%~dp0"

REM Official one-click local launcher.
REM Planning Tool production must run as ONE Node process / singolo processo.
REM No Node/npm/PowerShell knowledge required from the user.
REM Supports: START-PLANNING-TOOL.cmd [/nopause]
REM Chain: this CMD -> scripts\one-click-local.ps1 -> scripts\start-production.ps1

set "ROOT=%CD%"
set "NOPAUSE=0"
if /I "%~1"=="/nopause" set "NOPAUSE=1"

set "LOGDIR=%ROOT%\logs"
if not exist "%LOGDIR%" mkdir "%LOGDIR%" >nul 2>&1

where powershell >nul 2>&1
if errorlevel 1 (
  >>"%LOGDIR%\startup-error.log" echo [%DATE% %TIME%] ERRORE: PowerShell non trovato.
  echo PowerShell non trovato.
  if "%NOPAUSE%"=="1" exit /b 1
  pause
  exit /b 1
)

if "%NOPAUSE%"=="1" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\one-click-local.ps1" -Root "%ROOT%" -NoPause
) else (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\one-click-local.ps1" -Root "%ROOT%"
)

set "RC=%ERRORLEVEL%"
exit /b %RC%
