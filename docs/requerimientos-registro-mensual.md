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
