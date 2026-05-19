========================================
CLÍNICA APP - INSTRUCCIONES DE USO
========================================

REQUISITOS PREVIOS:
-------------------
1. Node.js instalado (https://nodejs.org/)
2. PostgreSQL instalado (https://www.postgresql.org/)
3. Puerto 3000 y 5000 libres

ESTRUCTURA DE CARPETAS:
----------------------
clinica-app/
├── frontend/       (Aplicación Vue.js)
├── backend/        (API Node.js/Express)
├── instalar.bat    (Script de instalación)
└── iniciar.bat     (Script para iniciar)

PASOS PARA EJECUTAR:
-------------------
1. Ejecuta "instalar.bat" como administrador
   - Ingresa tus credenciales de PostgreSQL cuando se soliciten
   - Espera a que termine la instalación

2. Ejecuta "iniciar.bat"
   - Se abrirán dos ventanas de comando
   - Una para el backend (puerto 3000)
   - Otra para el frontend (puerto variable)

3. Abre tu navegador en:
   - La URL que muestra la ventana del frontend
   - Normalmente: http://localhost:3000

USUARIO DE PRUEBA:
-----------------
Registra un nuevo usuario desde la aplicación

SOLUCIÓN DE PROBLEMAS:
---------------------
- Si el puerto 3000 está ocupado:
  Cambia PORT en backend/.env

- Si PostgreSQL no se conecta:
  Verifica que el servicio esté corriendo
  Comando: services.msc → buscar "postgresql"

- Si npm no se reconoce:
  Instala Node.js desde https://nodejs.org/

CONTACTO:
--------
Para soporte, contacta al desarrollador