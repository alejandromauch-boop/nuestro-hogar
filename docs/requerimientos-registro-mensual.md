# Requerimientos funcionales — registro mensual

## Necesidad identificada
La pantalla principal debe ofrecer un panorama claro de la economía del hogar sin convertirse en un listado extenso de movimientos. El detalle completo del período debe estar disponible en la sección Movimientos.

## Requerimientos
- Incorporar una vista mensual de movimientos dentro de la sección Movimientos.
- Mostrar ingresos y egresos del período seleccionado, ordenados por fecha.
- Mantener visibles fecha, concepto/categoría, importe y tipo (ingreso o gasto).
- Permitir cambiar de mes y consultar períodos anteriores sin perder el historial.
- Mostrar subtotales de ingresos y egresos y saldo del período.
- Mantener el alta, edición y eliminación de movimientos.
- Conservar la sincronización entre los dos usuarios: los cambios deben reflejarse en ambos dispositivos.

## Criterio de diseño
La experiencia debe parecerse a la lectura clara y compacta de una planilla mensual: registro visible, continuo y fácil de revisar. El balance funciona como resumen complementario. La pantalla principal presenta indicadores y accesos directos, mientras que el detalle completo se consulta bajo demanda en Movimientos.

## Relación con la versión 0.6
Este requerimiento complementa el alcance de autenticación, segundo factor obligatorio y sincronización de datos. Debe conservarse el diseño visual existente y utilizar únicamente datos ficticios en las pruebas.

## Estado
Requerimiento actualizado según la definición funcional más reciente. Todavía no implementado ni validado en la interfaz.


## Importación de la planilla familiar 2026

Fuente recibida: `Planilla2026_actualizada(1).xlsx`. Contiene pestañas de diciembre de 2025, enero a diciembre de 2026 y gastos diarios.

### Tratamiento de consumos de tarjeta (TC)
- Cada consumo marcado `TC` se registra como gasto en la fecha/mes del consumo, con medio de pago tarjeta y referencia a la tarjeta cuando esté disponible.
- Los consumos TC deben quedar diferenciados de débitos bancarios y pagos en efectivo.
- El resumen de tarjeta representa la deuda consolidada de esos consumos; no se vuelve a contabilizar como un segundo gasto.
- El pago del resumen se registra como cancelación de deuda/flujo de fondos, vinculado al resumen o cuenta de tarjeta, sin duplicar el gasto original.
- Los importes sin dato, conceptos sin fecha y estados ambiguos deben conservarse como pendientes de completar; no inferir importes ni fechas.
- Los consumos de meses anteriores permanecen en su mes original, aunque el resumen se pague en un mes posterior.

### Estructura de importación
1. Historial: conservar un resumen por mes de diciembre 2025 a noviembre 2026, con ingresos y gastos desglosados por los rubros que la planilla permita reconstruir.
2. Diciembre 2026: registrar individualmente ingresos, compromisos fijos, gastos del hogar y ocasionales, incluyendo monto previsto, monto pagado, fecha, saldo y estado.
3. Gastos diarios: importar los movimientos individuales con su fecha y categoría, sin duplicar los subtotales calculados en la misma pestaña.
4. Conciliación: comparar subtotales importados con los totales de cada hoja y señalar diferencias antes de confirmar la carga.

### Seguridad y calidad de datos
- No subir importes, nombres de proveedores, deudas ni movimientos reales a archivos públicos del repositorio.
- No cargar información real en la aplicación publicada de demostración/local.
- La importación real se realizará únicamente en tablas privadas del hogar en Supabase, con autenticación y políticas de acceso verificadas para los dos usuarios.
- Las pruebas previas utilizarán datos ficticios.
- La importación debe ser idempotente para evitar duplicados al repetirla.

## Estado de importación
Criterio TC confirmado por el usuario. La importación todavía no se ejecutó; pendiente de preparar y conciliar el lote y de confirmar que la aplicación segura puede leer los datos reales.


## Acceso de usuarios — decisión confirmada

- Dos cuentas individuales: una para Alejandro y otra para Laura.
- Método de acceso: correo electrónico y contraseña mediante Supabase Auth.
- No exigir MFA / segundo factor para el uso habitual.
- No utilizar cuentas de GitHub como credenciales de acceso a la aplicación: GitHub aloja el código; Supabase Auth autentica a los usuarios.
- Ambos usuarios deben pertenecer al mismo hogar y consultar/registrar los mismos movimientos, obligaciones y pagos.
- Mantener `created_by` para identificar quién creó cada registro.
- Las políticas RLS deben autorizar únicamente a miembros del hogar autenticados. No confiar en que el rol authenticated por sí solo autoriza el acceso.
- No habilitar acceso público ni importar datos reales hasta probar sesión, lectura, inserción, actualización y aislamiento de usuarios ajenos al hogar.

### Estado técnico verificado
- El HTML actualmente publicado en `main` guarda movimientos y gastos protegidos en `localStorage`; no está conectado a Supabase Auth ni sincroniza esos datos.
- En Supabase existe el hogar de prueba con dos membresías registradas y tablas de movimientos, obligaciones y pagos.
- La existencia de membresías no demuestra que ambos usuarios puedan iniciar sesión en la interfaz.
- Próximo trabajo: integrar Supabase Auth en el cliente usando únicamente la clave publicable/anon, comprobar el hogar asociado a `auth.uid()`, implementar lectura y escritura autenticadas y sincronización; luego preparar la importación privada del Excel.
- MFA no forma parte del requisito confirmado.
