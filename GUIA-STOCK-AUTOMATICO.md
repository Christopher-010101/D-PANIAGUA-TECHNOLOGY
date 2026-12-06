# Inventario por movimientos

El stock ya no vive en una columna editable de `productos`. El valor actual se calcula desde el último movimiento de `historial_inventario` mediante `existencia_producto_actual(id_producto)`.

## Registrar una entrada, salida o ajuste

1. Abre **Administración → Productos** y pulsa **Inventario** en la fila del artículo.
2. Elige entrada, salida o ajuste. En entrada/salida, indica unidades que se mueven; en ajuste, indica la existencia total final.
3. Escribe el motivo y guarda.

El RPC `registrar_movimiento_inventario` bloquea la fila del producto, valida que el resultado no sea negativo y registra el actor, el motivo, la existencia anterior, la resultante y la fecha dentro de una transacción.

## Pedidos

El checkout vuelve a leer precios y existencias y reserva el inventario en la misma transacción que crea el pedido. Los paquetes calculan disponibilidad desde la existencia de sus componentes; no tienen una columna propia de stock. Al cancelar o editar un pedido, PostgreSQL agrega los movimientos compensatorios al historial una sola vez.

Los pedidos anteriores a la migración conservan su inventario sin reposición automática al cancelarlos, porque la base antigua no registraba de forma fiable si ese stock se había reservado.

## Activación

Aplica primero las migraciones históricas pendientes y, al final, ejecuta una sola vez `database/migracion_esquema_espanol.sql` en Supabase SQL Editor. Haz una copia de seguridad antes. No ejecutes `migracion_stock_automatico.sql` ni migraciones históricas después del cambio de esquema.
