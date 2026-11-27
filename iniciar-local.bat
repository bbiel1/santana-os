@echo off
setlocal
cd /d "%~dp0"

set "PYTHON=python"
where python >nul 2>nul
if errorlevel 1 (
  where py >nul 2>nul
  if errorlevel 1 (
    echo.
    echo Python nao encontrado.
    echo Instale em https://www.python.org/downloads/ ou publique a pasta no Netlify.
    echo.
    pause
    exit /b 1
  )
  set "PYTHON=py"
)

echo.
echo Santana OS - servidor local
echo Abrindo http://localhost:8765/login.html
echo Mantenha esta janela aberta. Feche-a para encerrar o servidor.
echo.

start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:8765/login.html'"
%PYTHON% -m http.server 8765
