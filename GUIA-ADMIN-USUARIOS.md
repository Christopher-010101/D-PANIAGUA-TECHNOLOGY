# Administración de cuentas y roles

El panel de Usuarios lista las cuentas de Supabase Auth y sus roles. Los roles válidos son `administrador`, `empleado` y `cliente`, guardados como clave foránea `usuarios.id_rol → roles.id_rol`.

## Despliegue de la función

La Edge Function `admin-users` sirve la administración de cuentas y los mensajes de contacto. Despliégala desde la carpeta del proyecto con Supabase CLI:

```sh
supabase functions deploy admin-users --project-ref TU_PROJECT_REF
```

La función valida el JWT, consulta el rol activo en `usuarios`/`roles` y solo permite a administradores cambiar roles o cuentas. El personal puede listar y resolver mensajes. Las credenciales de `service_role` se usan solo en Supabase y nunca se publican en el sitio.

## Promover el primer administrador

1. Crea la cuenta en **Authentication → Users**.
2. Copia el UUID y ejecuta en SQL Editor, después de aplicar la migración española:

```sql
update public.usuarios
set id_rol = (select id_rol from public.roles where nombre_rol = 'administrador'),
    esta_activo = true
where id_usuario = 'UUID-DEL-USUARIO';
```

La función de alta Auth crea nuevas filas en `usuarios` con rol cliente. El cambio a administrador solo se realiza en un entorno confiable.

## Protección del historial

- No se puede desactivar al administrador que mantiene la sesión ni al último administrador activo.
- La función impide eliminar una cuenta con pedidos, reseñas o mensajes asociados. Conserva esos datos para no romper referencias ni perder el historial.
- El nombre se actualiza en los metadatos de Auth. El correo se consulta desde Auth; el sitio no guarda copias de esos campos en mensajes o reseñas.
