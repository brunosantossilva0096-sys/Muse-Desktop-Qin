@echo off
cd /d "%~dp0"
where npm >nul 2>&1 || (echo Instale Node.js primeiro. & pause & exit /b 1)
echo Consultando vulnerabilidades conhecidas no registro NPM...
call npm audit --audit-level=moderate
set "RESULT=%ERRORLEVEL%"
echo Codigo de resultado: %RESULT%
echo Nenhuma dependencia foi alterada automaticamente.
pause
exit /b %RESULT%
