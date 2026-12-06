# Reseñas

Desde el detalle de un producto, un cliente con sesión activa puede elegir de 1 a 5 estrellas y escribir su comentario. La reseña guarda `usuario_id` e `id_producto`; su autor se consulta desde Supabase Auth. Las reseñas de producto se publican al enviarse, mientras que las generales esperan moderación.

## Activación en Supabase

En una base existente, respalda los datos, aplica las migraciones históricas pendientes y ejecuta una sola vez:

`database/migracion_esquema_espanol.sql`

Si instalas desde cero, sigue el orden completo del `README.md`, incluida la migración final. No ejecutes las migraciones antiguas de reseñas después de esa migración.

## Reglas

- Solo usuarios autenticados pueden publicar.
- Cada reseña de producto se vincula al producto abierto en Detalles.
- Un usuario puede publicar una reseña por producto.
- `compra_verificada` permanece en `false`; no se afirma que la reseña corresponda a una compra.
- Los artículos de demostración locales no aceptan reseñas persistentes.
