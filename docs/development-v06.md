# Nuestro Hogar 0.6

Publicar la raíz de development-v0.6 en un origen HTTPS de prueba separado de producción. Incluir vendor, los iconos, manifest.webmanifest, sw.js, ambos HTML y ledger.js. El cliente Supabase JS 2.49.4 está incluido con su licencia. La clave publicable identifica el proyecto y no concede acceso a los registros.

Cada integrante entra con su correo y contraseña. La sesión se conserva en este dispositivo y se renueva mientras Supabase lo permita. En Configuración se puede cerrar la sesión. El acceso sigue restringido por membresía y RLS. Mantener el registro público desactivado. La migración password_access sustituye la exigencia de TOTP para el hogar compartido.

## Prueba en dos teléfonos

1. En A registrar un ingreso ficticio de 1234 ARS. En B comprobar el saldo y la etiqueta Otro integrante en Movimientos dentro de unos ocho segundos con la página visible.
2. En B registrar un gasto de 234 ARS. En A comprobar un cambio neto de 1000 ARS. Abrir la edición del mismo gasto en ambos equipos, guardar en B y comprobar que A no pueda sobrescribirlo con la versión anterior.
3. Eliminar los dos registros ficticios. Quedan archivados con auditoría. Verificar el saldo inicial y cerrar ambas sesiones.

Solo se comparten los movimientos ARS. Los gastos protegidos y las simulaciones se guardan por usuario en el navegador sin cifrado adicional. Los ejemplos locales de 0.5 no se suben ni se borran. No ingresar información sensible en el simulador. Sin conexión no se encolan operaciones.

## Verificación técnica

Ejecutar supabase/tests/ledger.sql completo en el editor SQL con dos miembros del mismo hogar. Emula claims y revierte la transacción. No usa contraseñas reales.
Para la interfaz, con Chromium y Playwright Python instalados, ejecutar desde la raíz python -m http.server 8123 --bind 127.0.0.1 y en otra terminal python tests/mobile.py. La prueba sustituye Auth y REST por respuestas ficticias.
