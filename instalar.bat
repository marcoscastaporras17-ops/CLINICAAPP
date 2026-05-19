@echo off
title Instalando Clinica App
echo ========================================
echo    INSTALANDO CLINICA APP
echo ========================================
echo.

cd /d "%~dp0"

echo [1/5] Verificando Node.js...
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js no esta instalado
    echo Descarga Node.js desde: https://nodejs.org/
    pause
    exit /b 1
)
echo [OK] Node.js encontrado

echo.
echo [2/5] Instalando dependencias del backend...
cd backend
call npm install
if errorlevel 1 (
    echo [ERROR] No se pudieron instalar las dependencias
    pause
    exit /b 1
)
echo [OK] Dependencias instaladas

echo.
echo.
echo [4/5] Creando archivo .env...
(
echo PORT=3000
echo DB_HOST=localhost
echo DB_PORT=5432
echo DB_USER=%PGUSER%
echo DB_PASSWORD=%PGPASSWORD%
echo DB_NAME=%DBNAME%
echo JWT_SECRET=clinica_app_secret_key_2024
echo JWT_EXPIRES_IN=7d
) > .env
echo [OK] Archivo .env creado

echo.
echo [5/5] Verificando frontend...
cd ..\frontend
if not exist "index.html" (
    echo [ERROR] No se encuentra index.html
    pause
    exit /b 1
)
echo [OK] Frontend verificado

cd ..

echo.
echo ========================================
echo    INSTALACION COMPLETADA!
echo ========================================
echo.
echo Para iniciar la aplicacion:
echo   Ejecuta: iniciar.bat
echo.
pause