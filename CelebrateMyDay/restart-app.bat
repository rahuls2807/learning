@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0manage-app.ps1" -Action Restart
exit /b %errorlevel%
