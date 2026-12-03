# Modelo relacional — D'Paniagua Technology

Este diagrama resume el esquema base (`database/schema.sql`) y las tablas y
columnas agregadas por las migraciones de reseñas, comercio y PayPal. Para crear
una base desde cero, sigue el orden indicado en `README.md` y aplica también
`database/migracion_paypal.sql` si vas a habilitar PayPal.

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : "perfil"
    PROFILES ||--o{ ORDERS : "realiza"
    PROFILES ||--o{ REVIEWS : "escribe"
    PROFILES ||--o{ ORDER_HISTORY : "cambia"
    PROFILES ||--o{ INVENTORY_HISTORY : "cambia"
    CATEGORIES ||--o{ PRODUCTS : "clasifica"
    PRODUCTS ||--o{ BUNDLE_ITEMS : "forma parte"
    BUNDLES ||--o{ BUNDLE_ITEMS : "incluye"
    ORDERS ||--o{ ORDER_ITEMS : "contiene"
    PRODUCTS o|--o{ ORDER_ITEMS : "se vende individualmente"
    BUNDLES o|--o{ ORDER_ITEMS : "se vende como combo"
    PRODUCTS o|--o{ REVIEWS : "recibe"
    ORDERS ||--o{ ORDER_HISTORY : "registra cambios"
    PRODUCTS o|--o{ INVENTORY_HISTORY : "registra cambios"

    PROFILES {
        uuid id PK,FK
        text full_name
        text phone
        text role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    CATEGORIES {
        uuid id PK
        text name UK
        text slug UK
        text description
    }
    PRODUCTS {
        uuid id PK
        uuid category_id FK
        text name
        text brand
        numeric price
        numeric compare_at_price
        integer stock
        text image_url
        text_array image_urls
        text_array features
        text offer_label
        text status
        boolean is_published
    }
    BUNDLES {
        uuid id PK
        text name
        numeric price
        integer stock
        timestamptz starts_at
        timestamptz ends_at
        text status
        boolean is_published
    }
    BUNDLE_ITEMS {
        uuid id PK
        uuid bundle_id FK
        uuid product_id FK
        integer quantity
    }
    ORDERS {
        uuid id PK
        uuid user_id FK
        numeric total
        numeric subtotal
        numeric shipping_cost
        numeric discount_amount
        jsonb delivery_address
        text status
        text payment_method
        text payment_status
        text paypal_order_id UK
        text payment_reference
        text payment_currency
        numeric payment_amount
        numeric payment_exchange_rate
        boolean inventory_released
        timestamptz created_at
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        uuid bundle_id FK
        integer quantity
        numeric unit_price
        numeric list_price
        jsonb components
    }
    REVIEWS {
        uuid id PK
        uuid user_id FK
        uuid product_id FK
        text display_name
        integer rating
        text body
        boolean is_visible
        boolean is_verified
    }
    ORDER_HISTORY {
        uuid id PK
        uuid order_id FK
        uuid changed_by FK
        text change_type
        jsonb changes
        timestamptz created_at
    }
    INVENTORY_HISTORY {
        uuid id PK
        uuid product_id FK
        uuid changed_by FK
        integer old_stock
        integer new_stock
        timestamptz created_at
    }
    CONTACT_MESSAGES {
        uuid id PK
        text name
        text email
        text phone
        text subject
        text message
        text status
        timestamptz created_at
    }
```

## Cómo se organiza

- `categories` y `products` separan los datos de categoría de los datos del artículo.
- `orders` y `order_items` representan compras y sus líneas. Cada línea contiene
  exactamente un producto o un combo; la base de datos comprueba esta regla.
- `bundles` y `bundle_items` resuelven la relación muchos-a-muchos entre combos y
  productos. `quantity` indica cuántas unidades del producto forman el combo.
- `profiles` extiende la cuenta de Supabase Auth con nombre, teléfono, rol y estado.
- Las reseñas pueden ser generales (`product_id` nulo) o referirse a un producto.
- `order_history` e `inventory_history` registran cambios para auditoría.
- `contact_messages` no depende de una cuenta; permite mensajes de visitantes.

## Normalización y datos históricos

Las categorías, productos, combos y líneas se relacionan por claves foráneas y
tablas puente; las restricciones únicas evitan duplicar una categoría, un
producto con el mismo nombre dentro de su categoría o una línea repetida de
producto/combo en un pedido. No encontré duplicación accidental entre esas
entidades en el esquema SQL.

Hay valores que parecen repetidos pero se guardan como fotografía histórica del
momento de compra: `orders.total` y los precios de `order_items` conservan lo
cobrado, mientras que `delivery_address`, `components` y `order_history.changes`
preservan la dirección y composición aunque el cliente cambie su perfil o el
administrador edite un combo más adelante. No conviene calcular recibos antiguos
a partir de los precios actuales del catálogo. `products.image_url` es la imagen
principal; `image_urls` contiene las imágenes adicionales, y `features` es la
lista de características mostradas en la ficha. Esas listas se mantienen como
atributos de presentación: el sitio no las usa como entidades independientes ni
para relacionarlas con otras filas.

## Claves

- **PK**: clave primaria que identifica una fila.
- **FK**: clave foránea que enlaza con otra tabla.
- **UK**: valor único.
- Las políticas RLS limitan las consultas según el rol y la identidad de Supabase.
  Las funciones transaccionales del checkout calculan precios y reservan
  inventario en PostgreSQL.
