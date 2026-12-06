# D'Paniagua Technology

Proyecto académico Full Stack con HTML5, CSS3, JavaScript puro, Supabase Auth y PostgreSQL.

> **Importante:** el catálogo y los registros de `database/datos_prueba.sql` usan modelos comerciales como referencia; los precios y existencias son datos ficticios de demostración. No representan inventario real ni ventas reales. Las direcciones, teléfono, correo y testimonios también son ilustrativos. Las fotografías de productos se cargan desde sus fuentes públicas y requieren conexión a Internet; cada tarjeta tiene una ilustración local de respaldo si una imagen externa deja de estar disponible.

## 1. Descomprimir y abrir

1. Descomprime `D-PANIAGUA-TECHNOLOGY.zip`.
2. Abre la carpeta `D-PANIAGUA-TECHNOLOGY` en Visual Studio Code.
3. Instala la extensión **Live Server** (recomendado) y pulsa *Go Live* sobre `index.html`.
4. No abras los HTML mediante `file://`: el servidor local evita problemas de módulos, rutas y políticas del navegador.

## 2. Configurar Supabase

1. Crea un proyecto en [Supabase](https://supabase.com/).
2. En **Project Settings → API**, copia Project URL y la clave pública `anon`/`publishable`.
3. Abre `js/supabase.js` y sustituye:
   - `https://TU-PROYECTO.supabase.co`
   - `TU_CLAVE_ANON_O_PUBLISHABLE`
4. Usa únicamente la clave pública en el navegador. **Nunca** pongas `service_role`, secretos ni contraseñas en JavaScript.

## 3. Crear tablas y políticas

En Supabase abre **SQL Editor → New query** y ejecuta primero las migraciones antiguas que todavía falten, en este orden:

1. `database/schema.sql`
2. `database/policies.sql`
3. `database/datos_prueba.sql` (opcional, contiene productos de demostración)
4. `database/migracion_metodos_pago.sql`
5. `database/migracion_comercio_admin.sql`
6. `database/migracion_paypal.sql` (necesaria para conservar la integración PayPal)
7. `database/migracion_esquema_espanol.sql` (migración final; se ejecuta una sola vez)

La migración final renombra el modelo a español, asigna roles, traslada los nombres de perfiles a Supabase Auth, migra marcas e imágenes, conserva mensajes antiguos sin cuenta en un archivo restringido y lleva el stock a un libro de movimientos. Está protegida por una transacción: ante un error, PostgreSQL revierte la operación completa. Haz una copia de seguridad antes de ejecutarla y no vuelvas a correr las migraciones antiguas después.

Si la base ya tiene datos reales, no repitas `schema.sql` ni `datos_prueba.sql`. Ejecuta solo las migraciones que falten y luego la migración final. La migración final requiere las tablas creadas por comercio y PayPal; si detecta que ya se renombró o quedó parcialmente aplicada, se detiene sin volver a ejecutarse.

El diseño final y sus pasos están en [DIAGRAMA-RELACIONAL.md](DIAGRAMA-RELACIONAL.md). No se ejecutó esta migración sobre el proyecto Supabase desplegado desde este entorno.

## 4. Crear el primer administrador de forma segura

1. En **Authentication → Users**, crea el usuario administrador con correo de tu propiedad y una contraseña robusta.
2. Copia el UUID de ese usuario.
3. Después de completar `migracion_esquema_espanol.sql`, en SQL Editor ejecuta, sustituyendo el UUID:
   ```sql
   update public.usuarios
   set id_rol = (select id_rol from public.roles where nombre_rol = 'administrador'),
       esta_activo = true
   where id_usuario = 'UUID-DEL-USUARIO';
   ```
4. Inicia sesión en `login.html` y entra a `admin/dashboard.html`.

El registro automático asigna siempre `customer`. No existe un formulario público para autoproclamarse administrador. El cambio de rol se realiza desde el entorno confiable de Supabase.

## 5. Iniciar la web

- Conecta Supabase como se explica arriba.
- Inicia Live Server desde `index.html`.
- Usa las páginas HTML independientes para navegar por categorías, reseñas, asistente, contacto y administración.
- Si Supabase no está configurado, la portada y el catálogo usan una vista previa local de productos ficticios. Los pedidos, autenticación, reseñas y mensajes requieren backend conectado.

## 6. Funcionalidades incluidas

- Páginas HTML independientes: inicio, siete categorías, reseñas, asistente, contacto, login, carrito y panel administrativo.
- Identidad visual responsive negra/roja, navbar translúcido, banner SVG local, tarjetas, estados hover y navegación.
- Catálogo: lectura de productos publicados desde Supabase, búsqueda, filtro por categoría y orden por precio; fallback de demostración claramente rotulado.
- Carrito persistente en `localStorage`, agregar, eliminar, cantidades y cálculo de total.
- Checkout con autenticación y validación de existencia calculada desde el historial de movimientos.
- Reseñas: usuario autenticado, validación, publicación inmediata y moderación administrativa.
- Asistente conversacional por reglas, con recomendaciones tomadas del catálogo publicado y disponibilidad.
- Supabase Auth: inicio/cierre de sesión y roles de administrador, empleado y cliente.
- Administración: estadísticas, productos y marcas relacionadas, movimientos de inventario, pedidos, cuentas, reseñas, mensajes y paquetes.
- Checkout: dirección de entrega guardada con el pedido y reserva transaccional de inventario para productos y combos.
- Contacto: solo usuarios autenticados pueden enviar una descripción; nombre y correo se leen de Auth y no se duplican en `mensajes_contacto`.
- Tablas y columnas de negocio en español, PK, FK, CHECK, índices, trigger de usuarios y políticas RLS.

## 7. Funcionalidades que requieren configuración externa

- Proyecto Supabase, copia de seguridad y ejecución manual de migraciones en SQL Editor.
- Crear usuario(s) en Supabase Auth y asignar el primer administrador desde SQL Editor.
- Datos reales, fotografías reales, precios, inventario, dirección, correo, teléfono y redes oficiales.
- La librería `@supabase/supabase-js` se carga desde CDN; se requiere conexión a Internet para Auth/DB.
- Despliega la función administrativa de usuarios desde la carpeta del proyecto con Supabase CLI:
  ```sh
  supabase functions deploy admin-users --project-ref TU_PROJECT_REF
  ```
  La función usa las variables seguras del entorno de Supabase y nunca expone `service_role` al navegador.
- Después de la migración final, despliega también `supabase/functions/paypal-checkout` para mantener los cobros PayPal conectados al esquema español.
- Para producción: almacenamiento de imágenes en Supabase Storage, correo transaccional y CAPTCHA/rate limiting para el formulario público de contacto.

## 8. Seguridad y límites conocidos

- RLS está activado en las tablas protegidas y los permisos se basan en `auth.uid()` y funciones de rol.
- Los visitantes solo leen productos publicados y categorías. Clientes solo consultan sus pedidos y crean reseñas propias.
- Los usuarios no pueden cambiar su rol mediante el cliente.
- El checkout de esta versión crea pedidos mediante una función RPC que vuelve a consultar precios y stock y reserva inventario dentro de una transacción. Las líneas y los totales no se pueden escribir directamente desde el navegador.
- Contacto público requiere CAPTCHA o rate limiting contra spam.
- La administración de imágenes en Storage no se incluye; el CRUD guarda URL de imágenes.
- El asistente es un motor de reglas local, no un modelo generativo ni una API de pago.
- Las tarjetas del catálogo usan fotografías de productos comerciales (Samsung, Lenovo, LG y Sony) alojadas por fuentes públicas; las ilustraciones SVG locales se conservan como respaldo si una fotografía externa no carga.

## 9. Pruebas sugeridas para la defensa

1. Abrir todas las páginas y comprobar enlaces del navbar/footer.
2. Añadir artículos desde una categoría, navegar a otra y comprobar persistencia del carrito.
3. Conectar Supabase, registrar un cliente en Auth y probar login.
4. Publicar una reseña: el nombre debe aparecer desde Auth, sin un campo de nombre duplicado.
5. Enviar un mensaje autenticado y comprobar la fila en `mensajes_contacto`; sin iniciar sesión el formulario no permite enviar.
6. Probar el asistente con una consulta y presupuesto; compara solo productos publicados disponibles.
7. Crear un administrador desde SQL y comprobar acceso al dashboard.
8. Entrar con usuario cliente a `/admin/dashboard.html`: la interfaz deniega acceso y RLS impide operaciones admin.
9. Probar productos, marcas, movimientos de stock, estados de pedidos, paquetes y moderación con rol de personal.
10. Revisar consola y pestaña Network en escritorio y móvil.

## 10. Tecnologías

- HTML5 semántico, CSS moderno y JavaScript ES6.
- Supabase JS v2 vía CDN para Auth y consultas PostgreSQL.
- PostgreSQL, triggers, funciones auxiliares y Row Level Security.
- No se utiliza framework de frontend.


## Registro y métodos de pago (actualización)
- Si aparece `email rate limit exceeded`, Supabase ha limitado temporalmente los correos de autenticación. Espera antes de reintentar; revisa Authentication → Rate Limits y el proveedor SMTP/email en Supabase. El frontend muestra ahora un mensaje explicativo y evita inducir reintentos repetidos.
- Ejecuta `database/migracion_metodos_pago.sql` y después `database/migracion_comercio_admin.sql` para habilitar el pedido con dirección, combos e inventario transaccional.
- Contra entrega registra el pedido con pago pendiente; el administrador lo confirma después de validar el cobro.
- WhatsApp abre una conversación con el carrito preparado al número 829-672-6146.
- PayPal ya tiene preparada la integración en `database/migracion_paypal.sql` y `supabase/functions/paypal-checkout`, pero no cobrará hasta ejecutar la migración opcional, desplegar la Edge Function y configurar las credenciales/tasa en Supabase. Sigue la guía `docs/PUBLICAR-Y-ACTIVAR-PAYPAL.md`; usa USD con una tasa DOP/USD guardada como secreto de servidor y prueba primero en Sandbox.
- Los pagos con tarjeta siguen deshabilitados.
- Para publicar en Netlify desde el repositorio conectado y enviar el sitemap a Google Search Console, consulta `docs/PUBLICAR-Y-ACTIVAR-PAYPAL.md`. `netlify.toml` ejecuta el build y publica solo `dist/`.
- Nunca solicites ni almacenes números de tarjeta o CVV en el frontend.
