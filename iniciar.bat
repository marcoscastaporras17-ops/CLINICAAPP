@echo off
title Clinica App - Iniciando
echo ========================================
echo    INICIANDO CLINICA APP
echo ========================================
echo.

cd /d "%~dp0"

echo Iniciando Backend...
start "Clinica Backend" cmd /k "cd backend && npm run dev"

timeout /t 3 >nul

echo Iniciando Frontend...
start "Clinica Frontend" cmd /k "cd frontend && npx serve ."

echo.
echo ========================================
echo    SERVIDORES INICIADOS!
echo ========================================
echo.
echo Backend:  http://localhost:3000
echo Frontend: Revisa la otra ventana
echo.
echo Para detener: Cierra las ventanas de comando
echo.
pause