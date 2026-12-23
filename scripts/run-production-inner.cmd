@echo off
setlocal EnableExtensions
cd /d "%~dp0\.."

set "LOGDIR=%CD%\logs"
if not exist "%LOGDIR%" mkdir "%LOGDIR%"

for /f %%I in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%I"
if not defined STAMP set "STAMP=manual"

set "OUTLOG=%LOGDIR%\app-%STAMP%.out.log"
set "ERRAPP=%LOGDIR%\app-%STAMP%.err.log"
echo %OUTLOG%> "%LOGDIR%\latest-out.log.path"
echo %ERRAPP%> "%LOGDIR%\latest-err.log.path"

set "NODE_ENV=production"
set "HOSTNAME=127.0.0.1"
set "PORT=3000"

call npm.cmd run start 1>>"%OUTLOG%" 2>>"%ERRAPP%"
exit /b %ERRORLEVEL%
