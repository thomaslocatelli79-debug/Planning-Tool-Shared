@echo off
REM Avvio produzione via CMD (non dipende da npm.ps1 / ExecutionPolicy)
cd /d "%~dp0\.."
call "%CD%\START-PLANNING-TOOL.cmd" %*
exit /b %ERRORLEVEL%
