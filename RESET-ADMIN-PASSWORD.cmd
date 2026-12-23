@echo off
setlocal EnableExtensions
cd /d "%~dp0"
call "%~dp0scripts\reset-admin-password.cmd" %*
exit /b %ERRORLEVEL%
