@echo off
setlocal
cd /d "%~dp0"
title Planning Tool — avvio pilot
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\pilot-launch.ps1"
set ERR=%ERRORLEVEL%
if not %ERR%==0 (
  echo.
  echo AVVIO BLOCCATO: test o build falliti.
  pause
  exit /b %ERR%
)
endlocal
