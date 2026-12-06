# Guía breve para exponer el proyecto

La rúbrica tiene seis criterios de 5 puntos. El sitio permite demostrar cinco desde el producto; la participación individual se demuestra con la explicación de cada integrante.

## Integrante 1: diseño, temática y navegación

> D'Paniagua Technology es una tienda de tecnología. Usamos una identidad visual negra y roja, tipografía consistente, tarjetas e ilustraciones SVG propias. La interfaz se adapta a móvil y escritorio. Desde el menú se puede ir a las categorías, ofertas, reseñas, contacto, cuenta y carrito. En el inicio se ve una presentación audiovisual original con subtítulos y lectura en voz alta.

Demostración: abre el menú en tamaño móvil, navega a una categoría y vuelve al inicio. Reproduce el video y activa el audio.

## Integrante 2: funciones y programación

> El catálogo carga productos publicados desde Supabase y ofrece búsqueda, filtros y orden por precio. El carrito conserva sus artículos, valida existencias y calcula totales. El registro y el inicio de sesión usan Supabase Auth. Las reseñas se publican al enviarlas y el personal puede ocultarlas o eliminarlas. El formulario de contacto valida nombre, correo y mensaje.

Demostración: busca y filtra un producto, revisa el carrito y enseña la validación del formulario. Aclara que un pago real de PayPal necesita Client ID y secretos; el pago con tarjeta no está habilitado.

## Integrante 3: base de datos y administración

> PostgreSQL guarda los datos del negocio en tablas relacionadas: categorías, marcas, productos, paquetes, pedidos, líneas de pedido, reseñas y usuarios. Se usan claves primarias y foráneas para relacionar registros. El inventario se conserva como movimientos, lo que permite reconstruir las existencias. Las políticas RLS limitan el acceso a los datos del cliente y del personal; el pedido y la reserva de existencias se realizan en una transacción.

Demostración: enseña el diagrama relacional, una tabla de productos y el panel administrativo. Explica la diferencia entre ocultar una reseña y eliminarla.

## Límites que deben comunicarse con claridad

- El catálogo y varios datos iniciales son demostrativos; se deben confirmar precios, existencias e imágenes antes de vender.
- PayPal está programado, pero no cobra hasta que se configure la cuenta del titular, sus credenciales y la función de Supabase. No mostrar credenciales privadas durante la exposición.
- El pago con tarjeta está desactivado. La tienda informa este límite para evitar que se confunda con un cobro disponible.
- La exposición individual se califica por estudiante: cada persona debe explicar su parte y contestar preguntas, no solo leer el texto.
