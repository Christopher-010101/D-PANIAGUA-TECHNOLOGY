# Publicar, indexar y activar PayPal

## Qué queda preparado

- `node scripts/build-site.mjs` crea `dist/` con solo HTML, CSS, JavaScript e imágenes del sitio. No copia `database/`, `docs/`, `tests/` ni `supabase/`.
- Netlify ejecuta `node scripts/build-site.mjs` desde el repositorio y publica solo `dist/`. El build usa la variable HTTPS `URL` de Netlify para crear canonical, `robots.txt` y `sitemap.xml`.
- Carrito, búsqueda, login y administración se marcan `noindex`. Los detalles de productos publicados reciben un título, descripción y canonical propios al cargarse.
- PayPal crea y captura órdenes desde una Supabase Edge Function; el servidor vuelve a validar precios y existencias.

**Google Search Console no aloja la página.** Netlify publica el sitio conectado al repositorio GitHub `Christopher-010101/D-PANIAGUA-TECHNOLOGY`; Search Console verifica esa URL y permite enviar el sitemap y solicitar el rastreo.

## 1. Preparar los datos reales

El README del proyecto identifica el catálogo, los precios, existencias, contactos y reseñas de ejemplo como datos ilustrativos. Antes de aceptar pedidos, la persona adulta responsable debe reemplazarlos por información real y revisar las condiciones de entrega, devoluciones, privacidad y contacto.

## 2. Publicar el sitio conectado a Netlify

El sitio ya está creado en Netlify como `d-paniagua-technology` y conectado con la rama `main` del repositorio indicado arriba. El archivo `netlify.toml` ejecuta el generador y define `dist/` como carpeta publicada. Netlify dispone la URL HTTPS principal como variable de build `URL`, así que el script genera el sitemap y los canonical con el dominio correcto.

1. Confirma en Netlify → **d-paniagua-technology** → **Deploys** que la rama de producción sea `main`.
2. Cuando los cambios se suban a `main`, Netlify debe iniciar una compilación automáticamente. La guía de Netlify explica los campos `command` y `publish` de `netlify.toml` [aquí](https://docs.netlify.com/build/configure-builds/file-based-configuration/) y el uso de la variable `URL` [aquí](https://docs.netlify.com/build/configure-builds/environment-variables/).
3. Espera a que el último deploy indique **Published** y abre `https://d-paniagua-technology.netlify.app`. Revisa portada, categorías, login, carrito e imágenes. Inicia sesión con una cuenta administradora para revisar las funciones protegidas por Supabase Auth y RLS.
4. Si Netlify no inicia el build automáticamente, abre **Deploys** y selecciona **Trigger deploy** → **Deploy site**.
5. Si más adelante conectas un dominio propio, configúralo en Netlify → **Domain management** y usa la URL HTTPS principal que aparece en la configuración de Netlify. Después de actualizar el dominio, revisa `URL` en las variables de build y vuelve a desplegar.

## 3. Verificar y pedir indexación en Google Search Console

1. Entra a [Google Search Console](https://search.google.com/search-console/) con una cuenta Google adulta que tenga permiso sobre el sitio o dominio.
2. Si ya tienes dominio propio y acceso a su DNS, agrega una propiedad **Dominio** con solo `tudominio.com` (sin `https://` ni rutas). Copia el TXT que Google entrega y agrégalo en el DNS del registrador.
3. Agrega una propiedad **Prefijo de URL** con la dirección exacta `https://d-paniagua-technology.netlify.app/`. Elige el método **Etiqueta HTML**, copia la etiqueta que Google te da y pégala dentro de `<head>` en `index.html`. Vuelve a subir el cambio a GitHub; Netlify volverá a compilar y desplegar. Después regresa a Search Console y pulsa **Verificar**.
4. Abre **Sitemaps**, escribe `sitemap.xml` y pulsa **Enviar**. Debe existir `https://d-paniagua-technology.netlify.app/sitemap.xml` y mostrar la dirección final correcta.
5. Abre **Inspección de URL**, pega la portada y las páginas públicas de categorías y ofertas. Pulsa **Probar URL publicada** y, si no muestra bloqueos, **Solicitar indexación**.
6. Revisa luego **Indexación de páginas** para ver cuáles Google incluyó o excluyó. Un sitemap y una solicitud ayudan a descubrir páginas, pero Google decide cuáles indexa y cuándo; la ayuda oficial recomienda esperar al menos una semana antes de diagnosticar una solicitud reciente.

Google distingue entre propiedad Dominio (verificación DNS) y Prefijo de URL (URL exacta y más métodos de verificación) en [su guía de propiedades](https://support.google.com/webmasters/answer/34592). La solicitud de rastreo se hace con [Inspección de URL](https://support.google.com/webmasters/answer/12482179).

El sitemap incluye la portada, categorías, ofertas, reseñas y contacto. Los productos usan URLs con `?id=` y metadatos dinámicos; Google puede descubrirlos desde los enlaces del catálogo, pero Search Console debe confirmar que el renderizado con JavaScript los ve correctamente.

## 4. Conectar la URL pública con Supabase Auth

En Supabase Dashboard → Authentication → URL Configuration:

1. Cambia **Site URL** a `https://d-paniagua-technology.netlify.app`.
2. Añade a **Redirect URLs** la URL exacta del sitio y la URL local de desarrollo que uses. Mantén las rutas locales solo para desarrollo.
3. Guarda y prueba registro, inicio de sesión, confirmación por correo y recuperación de contraseña.

La Site URL controla redirecciones predeterminadas de Auth, incluidas las de confirmación y restablecimiento; Supabase explica la configuración en [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## 5. Activar PayPal primero en Sandbox

PayPal usa USD en este checkout porque `DOP` no aparece en la lista estándar de monedas para las solicitudes de pagos Orders v2. República Dominicana sí aparece entre los países que pueden recibir y retirar fondos. Revisa las [monedas de pagos](https://developer.paypal.com/reference/currency-codes/) y las [funciones admitidas por país](https://developer.paypal.com/payouts/supported-features/).

1. La cuenta de PayPal y la decisión de vender deben pertenecer a una persona adulta responsable. Las condiciones de PayPal para República Dominicana exigen al menos 18 años o la mayoría de edad para que una persona física abra una cuenta; no uses una fecha falsa ni credenciales de otra persona. Consulta [las condiciones locales](https://www.paypal.com/do/legalhub/paypal/useragreement-full?locale.x=es_DO).
2. La persona titular crea una app en PayPal Developer → **Sandbox** → **Apps & Credentials**. Copia el **Client ID** y **Secret** de Sandbox y crea un usuario comprador Sandbox para probar.
3. En Supabase SQL Editor ejecuta una sola vez `database/migracion_paypal.sql`, después de `database/migracion_comercio_admin.sql` y de las migraciones anteriores del README.
4. En Supabase Dashboard → Edge Functions → Secrets guarda estos valores. No los escribas en el frontend:

   - `PAYPAL_CLIENT_ID`: Client ID de Sandbox.
   - `PAYPAL_CLIENT_SECRET`: Secret de Sandbox.
   - `PAYPAL_ENVIRONMENT`: `sandbox`.
   - `PAYPAL_DOP_PER_USD`: cuántos pesos dominicanos equivalen a 1 USD, tasa decidida y mantenida por la persona titular.

   La tasa se guarda con cada orden; el proyecto no descarga ni inventa una tasa de cambio. Supabase permite almacenar secretos para funciones y leerlos como variables de entorno según [su documentación](https://supabase.com/docs/guides/functions/secrets).
5. En `js/pagos-config.js`, reemplaza `paypalClientId: ""` por el **Client ID público de Sandbox**. El Client ID puede ir en el navegador; el Client Secret nunca.
6. Instala Supabase CLI como dependencia del proyecto, inicializa/linkea Supabase desde la carpeta del sitio y despliega la función. En Windows, los comandos oficiales con npm son:

   ```powershell
   npm install supabase --save-dev
   npx supabase login
   npx supabase init
   npx supabase link --project-ref PROJECT_REF
   npx supabase functions deploy paypal-checkout
   ```

   Si ya existe `supabase/config.toml`, omite `npx supabase init`. `PROJECT_REF` es el subdominio de la URL de Supabase, antes de `.supabase.co`. Supabase explica la instalación de CLI y el despliegue de funciones [aquí](https://supabase.com/docs/guides/local-development/cli/getting-started?platform=npx) y [aquí](https://supabase.com/docs/guides/functions/deploy).
7. Vuelve a generar y publicar el sitio para que incluya el Client ID de Sandbox.
8. Inicia sesión con un comprador Sandbox, crea un pedido pequeño, completa el pago y confirma en el panel que aparezca **Confirmado**. Repite cancelando el pago y verifica que el pedido no quede pagado y que el inventario reservado se libere.

PayPal recomienda que el navegador llame al servidor para crear y capturar la orden, y que el total se calcule en el servidor; este flujo sigue el [Checkout estándar](https://developer.paypal.com/checkout/integrate). La Edge Function de Supabase guarda el Client Secret fuera del navegador.

## 6. Pasar a cobros reales

Solo después de que la persona adulta titular compruebe que la cuenta recibe pagos y que todos los precios/tasas son correctos:

1. En PayPal Developer crea o abre la aplicación **Live** y copia su Client ID y Secret.
2. En Supabase cambia los secretos a `PAYPAL_ENVIRONMENT=live`, `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` de Live, y confirma `PAYPAL_DOP_PER_USD` con la persona responsable.
3. Cambia el `paypalClientId` público en `js/pagos-config.js` al Client ID de Live.
4. Despliega de nuevo `paypal-checkout` y el sitio.
5. Haz una transacción real solo con permiso de la persona titular y comprueba el pedido en PayPal y en el panel de la tienda.

Los pagos con tarjeta siguen deshabilitados: requieren otra integración y sus propias credenciales de servidor.
