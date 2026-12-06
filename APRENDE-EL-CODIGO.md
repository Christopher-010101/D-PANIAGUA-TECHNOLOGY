# Aprende el código de D'Paniagua Technology

Guía de estudio basada en los archivos actuales del proyecto.

## 1. Cómo está organizado

- `index.html` y páginas HTML: estructura y contenido.
- `css/`: colores, tamaños, distribución y diseño adaptable.
- `js/`: comportamiento, consultas, carrito, autenticación y panel.
- `database/schema.sql`: tablas, relaciones y restricciones.
- `database/policies.sql`: reglas RLS que controlan quién puede leer o modificar datos.
- `supabase/functions/`: operaciones que deben ejecutarse de forma segura en el servidor.

## 2. Los lenguajes

### HTML — estructura

Ejemplo de `admin/productos.html`:

```html
<form id="productCreate">
  <input name="name" placeholder="Nombre del producto" required>
  <input name="price" type="number" required>
  <button type="submit">Guardar producto</button>
</form>
```

`form` agrupa campos; `name` identifica cada dato; `required` obliga a completarlo; `id` permite que JavaScript encuentre el formulario.

### CSS — apariencia

Ejemplo:

```css
.product-card {
  border-radius: 16px;
  padding: 18px;
}
```

Cambia la apariencia de los elementos con clase `product-card`.

### JavaScript — comportamiento

Ejemplo:

```js
const precio = Number(formData.get("price"));
```

Lee el precio del formulario y lo convierte de texto a número antes de guardarlo.

## 3. Conexión con Supabase

Archivo: `js/supabase.js`.

- `SUPABASE_URL`: dirección del proyecto Supabase.
- `SUPABASE_ANON_KEY` (clave publicable): permite conectar el navegador, pero no sustituye las políticas RLS.
- `createClient(...)`: crea el cliente.
- `window.DP.db`: deja el cliente disponible para los otros archivos JavaScript.

Nunca pongas claves secretas o `service_role` en el navegador.

## 4. Cómo se registran los productos

Archivo: `admin/productos.html` contiene el formulario.
Archivo: `js/admin.js`, función `productsPage()`, carga categorías y registra los datos.

Al guardar se envía un objeto a `productos` con:
- `nombre_producto`, `id_marca` y `id_categoria`: nombre y referencias de los catálogos.
- `precio`, `precio_referencia`: precio actual y precio de comparación opcional.
- `imagen_principal`, `caracteristicas`, `descripcion`, `etiqueta_oferta`.
- `estado_producto` y `esta_publicado`: disponibilidad y publicación.

El formulario de producto no cambia existencias. El inventario se registra aparte en `historial_inventario`.

## 5. Agregar un producto desde el panel

1. Inicia sesión con una cuenta activa con rol `administrador` o `empleado` en `usuarios.id_rol`.
2. Abre Administración → Productos.
3. Escribe el nombre y elige una marca del catálogo; también puedes crear una marca nueva.
4. Escoge una categoría de la lista.
5. Escribe el precio y el descuento si aplica.
6. Pega el enlace directo de la imagen en `URL de imagen`.
7. Escribe características separadas por comas, por ejemplo: `128 GB, 8 GB RAM, AMOLED`.
8. Escribe una descripción.
9. Deja marcada la casilla de publicar si quieres que se vea en la tienda.
10. Pulsa Guardar producto; comienza con existencia cero.
11. En la fila del producto, pulsa **Inventario** y registra una entrada con el motivo.

### ¿Cómo conseguir el enlace de una imagen?

- Usa una imagen propia o una imagen cuyo uso tengas autorizado.
- En una página de imágenes, abre la imagen original y copia la dirección de la imagen, no la dirección de la página de producto.
- El enlace debe ser público, estable y comenzar por `https://`.
- Pruébalo abriéndolo en otra pestaña: debe mostrar la imagen sin pedir inicio de sesión.
- Algunos sitios bloquean el uso externo o cambian sus URL. Si no carga, usa una imagen alojada en un servicio/almacenamiento que controles, como Supabase Storage, y pega su URL pública.
- Recomendación: formato JPG, PNG o WebP; evita enlaces que caduquen o URL de búsqueda.

## 6. Qué ocurre después de guardar

1. JavaScript valida el formulario.
2. `db.from("productos").insert(v)` envía el registro a Supabase.
3. PostgreSQL valida campos, claves foráneas y restricciones.
4. RLS decide si el usuario administrador puede insertar.
5. El catálogo consulta `vista_productos_catalogo` y muestra la existencia calculada.

## 7. El stock

La existencia no se guarda en `productos`. `registrar_movimiento_inventario` registra entradas, salidas y ajustes con su motivo y las existencias antes/después. El checkout crea un movimiento de salida en la misma transacción que registra y reserva el pedido; una cancelación crea el movimiento de devolución correspondiente.

## 8. Ruta de estudio en cinco lecciones

1. HTML: identifica `form`, `input`, `select`, `button`, `id` y `name`.
2. CSS: localiza `.product-card`, `.admin-main` y las reglas `@media`.
3. JavaScript: estudia `productsPage()`, `FormData`, `Number()` y `db.from(...).insert(...)`.
4. SQL: estudia `categorias`, `productos`, `pedidos`, `detalle_pedidos`, `resenas` e `historial_inventario`.
5. Seguridad: estudia `policies.sql`, RLS, `auth.uid()` y la Edge Function.

## 9. Ejercicio para practicar

Registra un producto de prueba:
- Nombre: Mi celular de prueba
- Marca: selecciona una marca existente o añade una
- Categoría: Celulares
- Precio: 5000
- Existencia: registra 3 unidades desde el botón **Inventario**
- Imagen: una URL pública de una imagen que tengas derecho a utilizar
- Características: 128 GB, 6 GB RAM
- Publicado: sí

Después revisa que aparezca en la página Celulares, abre Ver detalles y confirma que se muestre la misma fotografía.
