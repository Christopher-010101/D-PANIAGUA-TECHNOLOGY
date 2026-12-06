CORRECCIÓN DEL SISTEMA DE RESEÑAS

1. Las páginas y archivos usan nombres ASCII: resenas.html, css/resenas.css, js/resenas.js y admin/resenas.html.
2. Las reseñas se vinculan a cuentas autenticadas mediante `usuario_id`. Su nombre de autor se consulta desde Supabase Auth; `resenas` no duplica nombre ni correo.
3. Las reseñas de producto solo se guardan para productos existentes en Supabase. Los artículos de demostración locales no tienen un registro persistente.
4. El personal puede publicar, ocultar y eliminar reseñas desde el panel.

IMPORTANTE: aplica las migraciones históricas pendientes y después ejecuta una sola vez `database/migracion_esquema_espanol.sql`. No ejecutes `fix_resenas.sql` ni las migraciones antiguas de reseñas después. Asigna el rol `administrador` en `public.usuarios` usando `id_rol`.

Para enviar reseñas, el cliente debe iniciar sesión. La página general deja las reseñas pendientes de moderación; una reseña de producto se publica al enviarse.
