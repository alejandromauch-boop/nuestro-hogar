# Nuestro Hogar 0.6

Publicar la raíz de development-v0.6 en un origen HTTPS de prueba separado de producción. Incluir vendor, los iconos, manifest.webmanifest, sw.js, ambos HTML y ledger.js. El cliente Supabase JS 2.49.4 está incluido con su licencia. La clave publicable identifica el proyecto y no concede acceso a los registros.

La migración shared_ledger_totp ya se aplicó en el proyecto indicado. No volver a ejecutarla. Las ocho tablas requieren AAL2 y método totp. Mantener las dos membresías existentes bajo administración exclusiva, sin altas públicas. En Authentication → Multi-Factor Authentication verificar que TOTP permita inscripción y verificación. Conservar acceso al autenticador para futuros ingresos.

Cada integrante entra con su correo y contraseña. En el primer acceso, agregar la clave manualmente en el autenticador del mismo teléfono o escanear el QR desde otra pantalla. Ingresar el código de seis cifras. La sesión se conserva en este dispositivo y se renueva mientras Supabase lo permita. Al volver se comprueban el segundo factor y la membresía. En un dispositivo compartido, cerrá la sesión al terminar. Configuración permite salir.

## Prueba en dos teléfonos

1. En A registrar un ingreso ficticio de 1234 ARS. En B comprobar el saldo y la etiqueta Otro integrante en Movimientos dentro de unos ocho segundos con la página visible.
2. En B registrar un gasto de 234 ARS. En A comprobar un cambio neto de 1000 ARS. Abrir la edición del mismo gasto en ambos equipos, guardar en B y comprobar que A no pueda sobrescribirlo con la versión anterior.
3. Eliminar los dos registros ficticios. Quedan archivados con auditoría. Verificar el saldo inicial y cerrar ambas sesiones.

Solo se comparten los movimientos ARS. Los gastos protegidos y las simulaciones se guardan por usuario en el navegador sin cifrado adicional. Los ejemplos locales de 0.5 no se suben ni se borran. No ingresar información sensible en el simulador. Sin conexión no se encolan operaciones.

## Verificación técnica

Ejecutar supabase/tests/ledger.sql completo en el editor SQL con dos miembros del mismo hogar. Emula claims y revierte la transacción. No verifica códigos reales.
Para la interfaz, con Chromium y Playwright Python instalados, ejecutar desde la raíz python -m http.server 8123 --bind 127.0.0.1 y en otra terminal python tests/mobile.py. La prueba sustituye Auth y REST por respuestas ficticias.
