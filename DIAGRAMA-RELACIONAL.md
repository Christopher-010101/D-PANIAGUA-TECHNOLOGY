# Modelo relacional final

El siguiente esquema corresponde a `database/migracion_esquema_espanol.sql`. Los datos de identidad que administra Supabase permanecen en `auth.users`; el esquema público guarda solo las referencias y datos de negocio.

```mermaid
erDiagram
    AUTH_USERS ||--|| USUARIOS : "identidad"
    ROLES ||--o{ USUARIOS : "asigna"
    USUARIOS ||--o{ PEDIDOS : "realiza"
    USUARIOS ||--o{ RESENAS : "escribe"
    USUARIOS ||--o{ MENSAJES_CONTACTO : "envía"
    USUARIOS o|--o{ HISTORIAL_PEDIDOS : "actúa"
    USUARIOS o|--o{ HISTORIAL_INVENTARIO : "registra"
    CATEGORIAS ||--o{ PRODUCTOS : "clasifica"
    CATEGORIAS ||--o{ PAQUETES : "clasifica"
    MARCAS o|--o{ PRODUCTOS : "identifica"
    PRODUCTOS ||--o{ IMAGENES_PRODUCTOS : "tiene"
    PRODUCTOS ||--o{ HISTORIAL_INVENTARIO : "movimientos"
    PAQUETES ||--|{ DETALLE_PAQUETES : "incluye"
    PRODUCTOS ||--o{ DETALLE_PAQUETES : "compone"
    PEDIDOS ||--|{ DETALLE_PEDIDOS : "contiene"
    PRODUCTOS o|--o{ DETALLE_PEDIDOS : "se vende"
    PAQUETES o|--o{ DETALLE_PEDIDOS : "se vende"
    DETALLE_PEDIDOS ||--|{ DETALLE_PEDIDO_COMPONENTES : "congela componentes"
    PRODUCTOS ||--o{ DETALLE_PEDIDO_COMPONENTES : "componente vendido"
    PRODUCTOS o|--o{ RESENAS : "recibe"
    PEDIDOS ||--o{ HISTORIAL_PEDIDOS : "cambios"

    ROLES {
        smallint id_rol PK
        text nombre_rol UK
        text descripcion
    }
    USUARIOS {
        uuid id_usuario PK,FK
        smallint id_rol FK
        text telefono
        boolean esta_activo
        timestamptz fecha_creacion
        timestamptz fecha_actualizacion
    }
    CATEGORIAS {
        uuid id_categoria PK
        text nombre_categoria UK
        text descripcion
    }
    MARCAS {
        uuid id_marca PK
        text nombre_marca UK
        text descripcion
    }
    PRODUCTOS {
        uuid id_producto PK
        uuid id_categoria FK
        uuid id_marca FK
        text nombre_producto
        numeric precio
        numeric precio_referencia
        text imagen_principal
        text_array caracteristicas
        text estado_producto
        boolean esta_publicado
    }
    IMAGENES_PRODUCTOS {
        uuid id_imagen PK
        uuid id_producto FK
        text url_imagen
        smallint orden
    }
    HISTORIAL_INVENTARIO {
        uuid id_movimiento PK
        bigint secuencia UK
        uuid id_producto FK
        text tipo_movimiento
        integer cantidad
        integer existencia_anterior
        integer existencia_resultante
        text motivo_movimiento
        uuid usuario_id FK
        timestamptz fecha_movimiento
    }
    PAQUETES {
        uuid id_paquete PK
        uuid id_categoria FK
        text nombre_paquete
        numeric precio
        text estado_paquete
        timestamptz fecha_inicio
        timestamptz fecha_fin
    }
    DETALLE_PAQUETES {
        uuid id_detalle_paquete PK
        uuid id_paquete FK
        uuid id_producto FK
        integer cantidad
    }
    PEDIDOS {
        uuid id_pedido PK
        uuid usuario_id FK
        numeric total
        numeric subtotal
        jsonb direccion_entrega
        text estado_pedido
        text metodo_pago
        text estado_pago
        text id_orden_paypal UK
        text referencia_pago
        boolean inventario_repuesto
    }
    DETALLE_PEDIDOS {
        uuid id_detalle_pedido PK
        uuid id_pedido FK
        uuid id_producto FK
        uuid id_paquete FK
        integer cantidad
        numeric precio_unitario
        numeric precio_lista
        numeric subtotal
    }
    DETALLE_PEDIDO_COMPONENTES {
        uuid id_componente PK
        uuid id_detalle_pedido FK
        uuid id_producto FK
        integer cantidad
    }
    RESENAS {
        uuid id_resena PK
        uuid usuario_id FK
        uuid id_producto FK
        integer calificacion
        text comentario
        boolean esta_visible
        boolean compra_verificada
    }
    MENSAJES_CONTACTO {
        uuid id_mensaje PK
        uuid usuario_id FK
        text descripcion
        text estado_mensaje
        timestamptz fecha_envio
        timestamptz fecha_respuesta
    }
    HISTORIAL_PEDIDOS {
        uuid id_historial_pedido PK
        uuid id_pedido FK
        uuid usuario_id FK
        text tipo_cambio
        jsonb cambios
        timestamptz fecha_cambio
    }
```

## Por qué este diseño evita duplicados

- `usuarios` se relaciona 1 a 1 con `auth.users` por UUID. El nombre y el correo se obtienen de Auth; no se copian en perfiles, reseñas o mensajes. El teléfono de entrega/perfil sigue siendo un dato distinto.
- `roles` define `administrador`, `empleado` y `cliente`; cada perfil guarda una clave foránea `id_rol`, no texto libre.
- `marcas` y `categorias` son catálogos independientes. `productos` y `paquetes` guardan sus claves foráneas, evitando repetir nombres de marca o categoría.
- Las imágenes adicionales viven en `imagenes_productos`; `productos.imagen_principal` conserva una sola imagen principal. Las antiguas imágenes se trasladan sin perder sus URL.
- `productos` no guarda stock. `historial_inventario` almacena cada entrada, salida o ajuste con existencia anterior y resultante. `existencia_producto_actual(id_producto)` calcula la existencia vigente desde el último movimiento.
- `paquetes` no tiene existencia ni una bandera de publicación duplicada. Su único estado de disponibilidad es `estado_paquete`; el número de paquetes disponibles se calcula desde los componentes y el inventario de productos.
- `detalle_paquetes` es la tabla puente entre productos y paquetes. `detalle_pedidos` conserva cantidad y precio de venta; `subtotal` se genera desde cantidad por precio unitario. `detalle_pedido_componentes` congela la composición histórica de cada línea, para que una futura edición de un paquete no cambie el registro de pedidos anteriores.
- `direccion_entrega` es una fotografía de la dirección de ese pedido. Es diferente a un perfil de usuario y se conserva para el historial de entrega.
- Los mensajes anónimos heredados que no se pueden asociar con seguridad a una cuenta quedan en `mensajes_contacto_legados`, con acceso restringido al personal. Los nuevos mensajes solo guardan usuario, descripción, estado y fechas.

## Relaciones y restricciones clave

- Cada línea de `detalle_pedidos` corresponde a un producto o a un paquete, nunca a ambos; la base de datos lo valida.
- La reserva de inventario, el pedido y sus líneas se crean en una misma transacción. Cancelar o editar el pedido agrega movimientos compensatorios al historial.
- RLS limita productos y paquetes internos al personal, pedidos a su propietario o personal, y mensajes a su propietario o personal. Las funciones `registrar_movimiento_inventario`, `create_order_with_inventory` y `admin_update_order` verifican roles en PostgreSQL.
- `vista_productos_catalogo` y `vista_paquetes_catalogo` presentan nombres relacionados y disponibilidad calculada a la interfaz, sin reintroducir columnas duplicadas.

## Migración

Antes de ejecutarla, respalda la base actual. Aplica las migraciones históricas pendientes en el orden del `README.md` y corre `database/migracion_esquema_espanol.sql` exactamente una vez. El archivo usa una transacción; sus precondiciones impiden reejecutarlo sobre un esquema renombrado o parcial. Los pasos de Supabase están documentados en el README.
