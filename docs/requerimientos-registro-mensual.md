# Requerimientos funcionales — registro mensual

## Necesidad identificada
La pantalla actual prioriza el balance y hace que el registro detallado de ingresos y gastos pierda visibilidad. Se busca recuperar la ventaja práctica de una planilla mensual: poder consultar de un vistazo, en una misma pantalla, los movimientos del mes.

## Requerimientos a considerar para la próxima actualización
- Incorporar una vista mensual de movimientos como pantalla principal de consulta del registro.
- Mostrar en una misma vista todos los ingresos y egresos del período seleccionado, ordenados por fecha.
- Mantener visibles los datos esenciales de cada movimiento: fecha, concepto/categoría, importe y tipo (ingreso o gasto).
- Permitir cambiar de mes y consultar períodos anteriores sin perder el historial.
- Mostrar subtotales de ingresos y egresos y el saldo del período, sin que el balance reemplace u oculte el detalle de movimientos.
- Mantener el alta, edición y eliminación de movimientos desde esa vista o con acceso directo.
- Conservar la sincronización entre los dos usuarios: los cambios deben reflejarse en ambos dispositivos.

## Criterio de diseño
La experiencia debe parecerse a la lectura clara y compacta de una planilla mensual: registro visible, continuo y fácil de revisar. El balance funciona como resumen complementario, no como sustituto del libro de movimientos.

## Relación con la versión 0.6
Este requerimiento complementa el alcance de autenticación, segundo factor obligatorio y sincronización de datos. Debe conservarse el diseño visual existente y evitar introducir datos financieros reales en las pruebas; utilizar únicamente datos ficticios.

## Estado
Requerimiento documentado; todavía no implementado ni validado en la interfaz.
