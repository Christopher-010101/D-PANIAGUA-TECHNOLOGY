-- Ejecutar una sola vez, después de las migraciones de comercio y PayPal.
-- Hace los cambios dentro de una transacción y conserva los datos históricos.
begin;

do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.products') is null
    or to_regclass('public.categories') is null or to_regclass('public.orders') is null
    or to_regclass('public.order_items') is null or to_regclass('public.reviews') is null
    or to_regclass('public.bundles') is null or to_regclass('public.bundle_items') is null
    or to_regclass('public.order_history') is null or to_regclass('public.inventory_history') is null
    or to_regclass('public.contact_messages') is null then
    raise exception 'No se encontraron las tablas originales. Aplica primero las migraciones base, comercio y PayPal; no se creó ninguna tabla duplicada.';
  end if;
  if to_regclass('public.usuarios') is not null or to_regclass('public.productos') is not null
    or to_regclass('public.pedidos') is not null then
    raise exception 'El esquema ya fue renombrado o está parcialmente migrado. No vuelvas a ejecutar este archivo; revisa el estado con un administrador.';
  end if;
end;
$$;

alter table public.profiles rename to usuarios;
alter table public.categories rename to categorias;
alter table public.products rename to productos;
alter table public.orders rename to pedidos;
alter table public.order_items rename to detalle_pedidos;
alter table public.reviews rename to resenas;
alter table public.bundles rename to paquetes;
alter table public.bundle_items rename to detalle_paquetes;
alter table public.order_history rename to historial_pedidos;
alter table public.inventory_history rename to historial_inventario_anterior;
alter table public.contact_messages rename to mensajes_contacto_legados;

do $$
declare v record;
begin
  for v in select * from (values
    ('usuarios','id','id_usuario'),('usuarios','full_name','nombre_completo'),
    ('usuarios','phone','telefono'),('usuarios','role','rol_anterior'),
    ('usuarios','is_active','esta_activo'),('usuarios','created_at','fecha_creacion'),
    ('usuarios','updated_at','fecha_actualizacion'),
    ('categorias','id','id_categoria'),('categorias','name','nombre_categoria'),
    ('categorias','description','descripcion'),('categorias','created_at','fecha_creacion'),
    ('productos','id','id_producto'),('productos','category_id','id_categoria'),
    ('productos','name','nombre_producto'),('productos','brand','marca_anterior'),('productos','description','descripcion'),
    ('productos','price','precio'),('productos','compare_at_price','precio_referencia'),
    ('productos','image_url','imagen_principal'),('productos','image_urls','imagenes_adicionales'),
    ('productos','features','caracteristicas'),('productos','offer_label','etiqueta_oferta'),
    ('productos','status','estado_producto'),('productos','is_published','esta_publicado'),('productos','created_at','fecha_creacion'),
    ('productos','updated_at','fecha_actualizacion'),
    ('pedidos','id','id_pedido'),('pedidos','user_id','usuario_id'),('pedidos','status','estado_pedido'),
    ('pedidos','created_at','fecha_creacion'),('pedidos','updated_at','fecha_actualizacion'),
    ('pedidos','delivery_address','direccion_entrega'),('pedidos','shipping_cost','costo_envio'),
    ('pedidos','discount_amount','monto_descuento'),('pedidos','payment_status','estado_pago'),
    ('pedidos','inventory_released','inventario_repuesto'),('pedidos','payment_method','metodo_pago'),
    ('pedidos','paypal_order_id','id_orden_paypal'),('pedidos','payment_reference','referencia_pago'),
    ('pedidos','payment_currency','moneda_pago'),('pedidos','payment_amount','monto_pago'),
    ('pedidos','payment_exchange_rate','tasa_cambio_pago'),
    ('detalle_pedidos','id','id_detalle_pedido'),('detalle_pedidos','order_id','id_pedido'),
    ('detalle_pedidos','product_id','id_producto'),('detalle_pedidos','bundle_id','id_paquete'),
    ('detalle_pedidos','quantity','cantidad'),('detalle_pedidos','unit_price','precio_unitario'),
    ('detalle_pedidos','list_price','precio_lista'),('detalle_pedidos','components','componentes'),
    ('detalle_pedidos','created_at','fecha_creacion'),
    ('resenas','id','id_resena'),('resenas','user_id','usuario_id'),
    ('resenas','product_id','id_producto'),('resenas','rating','calificacion'),
    ('resenas','body','comentario'),('resenas','is_visible','esta_visible'),
    ('resenas','is_verified','compra_verificada'),('resenas','created_at','fecha_publicacion'),
    ('paquetes','id','id_paquete'),('paquetes','name','nombre_paquete'),
    ('paquetes','description','descripcion'),('paquetes','image_url','imagen_principal'),
    ('paquetes','price','precio'),('paquetes','starts_at','fecha_inicio'),
    ('paquetes','ends_at','fecha_fin'),('paquetes','status','estado_anterior'),
    ('paquetes','is_published','publicado_anterior'),('paquetes','created_at','fecha_creacion'),
    ('paquetes','updated_at','fecha_actualizacion'),
    ('detalle_paquetes','id','id_detalle_paquete'),('detalle_paquetes','bundle_id','id_paquete'),
    ('detalle_paquetes','product_id','id_producto'),('detalle_paquetes','quantity','cantidad'),
    ('historial_pedidos','id','id_historial_pedido'),('historial_pedidos','order_id','id_pedido'),
    ('historial_pedidos','changed_by','usuario_id'),('historial_pedidos','change_type','tipo_cambio'),
    ('historial_pedidos','changes','cambios'),('historial_pedidos','created_at','fecha_cambio'),
    ('historial_inventario_anterior','id','id_movimiento_anterior'),
    ('historial_inventario_anterior','product_id','id_producto'),
    ('historial_inventario_anterior','changed_by','usuario_id'),
    ('historial_inventario_anterior','old_stock','existencia_anterior'),
    ('historial_inventario_anterior','new_stock','existencia_resultante'),
    ('historial_inventario_anterior','created_at','fecha_movimiento'),
    ('mensajes_contacto_legados','id','id_mensaje'),('mensajes_contacto_legados','name','nombre_remitente'),
    ('mensajes_contacto_legados','email','correo_remitente'),('mensajes_contacto_legados','phone','telefono_remitente'),
    ('mensajes_contacto_legados','subject','asunto_anterior'),
    ('mensajes_contacto_legados','message','descripcion'),('mensajes_contacto_legados','status','estado_mensaje'),
    ('mensajes_contacto_legados','created_at','fecha_envio')
  ) as renombres(tabla,anterior,nuevo)
  loop
    if exists(select 1 from information_schema.columns where table_schema='public' and table_name=v.tabla and column_name=v.anterior)
      and not exists(select 1 from information_schema.columns where table_schema='public' and table_name=v.tabla and column_name=v.nuevo) then
      execute format('alter table public.%I rename column %I to %I',v.tabla,v.anterior,v.nuevo);
    end if;
  end loop;
end;
$$;

create table public.roles (
  id_rol smallint generated by default as identity primary key,
  nombre_rol text not null unique check (nombre_rol in ('administrador','empleado','cliente')),
  descripcion text not null default '',
  fecha_creacion timestamptz not null default now()
);
insert into public.roles(id_rol,nombre_rol,descripcion) values
  (1,'administrador','Acceso total al panel y a la configuración.'),
  (2,'empleado','Gestiona catálogo, inventario, pedidos, mensajes y reseñas.'),
  (3,'cliente','Gestiona su cuenta, sus pedidos y sus reseñas.')
on conflict (nombre_rol) do update set descripcion=excluded.descripcion;
select setval(pg_get_serial_sequence('public.roles','id_rol'),greatest((select max(id_rol) from public.roles),1),true);

-- Cubre cuentas Auth que no tenían una fila de perfil para que todas reciban un rol.
insert into public.usuarios(id_usuario,nombre_completo,telefono,rol_anterior,esta_activo,fecha_creacion,fecha_actualizacion)
select a.id,nullif(a.raw_user_meta_data->>'full_name',''),nullif(a.phone,''),'customer',true,a.created_at,coalesce(a.updated_at,a.created_at)
from auth.users a left join public.usuarios u on u.id_usuario=a.id where u.id_usuario is null;

alter table public.usuarios add column id_rol smallint;
update public.usuarios u set id_rol=case lower(coalesce(u.rol_anterior,''))
  when 'admin' then 1 when 'administrador' then 1 when 'employee' then 2 when 'empleado' then 2 else 3 end;
alter table public.usuarios alter column id_rol set not null;
alter table public.usuarios add constraint usuarios_rol_fk foreign key(id_rol) references public.roles(id_rol) on delete restrict;
alter table public.usuarios drop column rol_anterior;
alter table public.usuarios alter column telefono drop not null;
alter table public.usuarios alter column telefono drop default;

-- El nombre canónico vive en Auth. Completa metadatos que faltaban antes de quitar el duplicado de perfiles.
update auth.users a set raw_user_meta_data=coalesce(a.raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',u.nombre_completo)
from public.usuarios u
where a.id=u.id_usuario and nullif(trim(coalesce(a.raw_user_meta_data->>'full_name','')),'') is null
  and nullif(trim(coalesce(u.nombre_completo,'')),'') is not null;
update auth.users a set raw_user_meta_data=coalesce(a.raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',r.nombre_anterior)
from (select distinct on(usuario_id) usuario_id,nombre_anterior from (
  select usuario_id,display_name as nombre_anterior,fecha_publicacion from public.resenas where nullif(trim(display_name),'') is not null
) q order by usuario_id,fecha_publicacion desc) r
where a.id=r.usuario_id and nullif(trim(coalesce(a.raw_user_meta_data->>'full_name','')),'') is null;
alter table public.usuarios drop column nombre_completo;

create table public.marcas (
  id_marca uuid primary key default gen_random_uuid(),
  nombre_marca text not null check(length(trim(nombre_marca)) between 1 and 120),
  descripcion text not null default '',
  fecha_creacion timestamptz not null default now()
);
create unique index marcas_nombre_normalizado_uidx on public.marcas(lower(trim(nombre_marca)));
insert into public.marcas(nombre_marca)
select min(trim(marca_anterior)) from public.productos where nullif(trim(marca_anterior),'') is not null group by lower(trim(marca_anterior))
on conflict do nothing;
alter table public.productos add column id_marca uuid;
update public.productos p set id_marca=m.id_marca from public.marcas m
where lower(trim(m.nombre_marca))=lower(trim(p.marca_anterior));
alter table public.productos add constraint productos_marca_fk foreign key(id_marca) references public.marcas(id_marca) on delete set null;

create table public.imagenes_productos (
  id_imagen uuid primary key default gen_random_uuid(),
  id_producto uuid not null references public.productos(id_producto) on delete cascade,
  url_imagen text not null check(url_imagen ~ '^https?://'),
  orden smallint not null default 1 check(orden>0),
  fecha_creacion timestamptz not null default now(),
  unique(id_producto,orden),
  unique(id_producto,url_imagen)
);
insert into public.imagenes_productos(id_producto,url_imagen,orden)
select p.id_producto,x.url, x.ordinality::smallint
from public.productos p
cross join lateral unnest(coalesce(p.imagenes_adicionales,'{}'::text[])) with ordinality x(url,ordinality)
where nullif(trim(x.url),'') is not null and x.url ~ '^https?://'
  and x.url is distinct from p.imagen_principal
on conflict do nothing;

-- Conserva los mensajes legados: los de cuentas reconocidas pasan a la tabla nueva;
-- los mensajes anónimos no asociables permanecen en mensajes_contacto_legados con acceso restringido.
create table public.mensajes_contacto (
  id_mensaje uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuarios(id_usuario) on delete restrict,
  descripcion text not null check(length(trim(descripcion)) between 10 and 3000),
  estado_mensaje text not null default 'nuevo' check(estado_mensaje in ('nuevo','leido','resuelto')),
  fecha_envio timestamptz not null default now(),
  fecha_respuesta timestamptz
);
insert into public.mensajes_contacto(id_mensaje,usuario_id,descripcion,estado_mensaje,fecha_envio)
select m.id_mensaje,u.id_usuario,m.descripcion,
  case m.estado_mensaje when 'read' then 'leido' when 'resolved' then 'resuelto' else 'nuevo' end,
  m.fecha_envio
from public.mensajes_contacto_legados m
join auth.users a on lower(a.email)=lower(m.correo_remitente)
join public.usuarios u on u.id_usuario=a.id
where length(trim(m.descripcion)) between 10 and 3000;
delete from public.mensajes_contacto_legados m where exists(
  select 1 from public.mensajes_contacto n where n.id_mensaje=m.id_mensaje
);

alter table public.paquetes add column id_categoria uuid;
insert into public.categorias(id_categoria,nombre_categoria,slug,descripcion)
select gen_random_uuid(),
  min(coalesce(nullif(trim(p.category),''),'Sin categoría')),
  'migracion-' || substr(md5(lower(min(coalesce(nullif(trim(p.category),''),'Sin categoría')))),1,24),
  'Categoría migrada de paquetes'
from public.paquetes p
where not exists(select 1 from public.categorias c where lower(trim(c.nombre_categoria))=lower(coalesce(nullif(trim(p.category),''),'Sin categoría')))
group by lower(coalesce(nullif(trim(p.category),''),'Sin categoría'))
on conflict do nothing;
update public.paquetes p set id_categoria=c.id_categoria from public.categorias c
where lower(trim(c.nombre_categoria))=lower(coalesce(nullif(trim(p.category),''),'Sin categoría'));
alter table public.paquetes alter column id_categoria set not null;
alter table public.paquetes add constraint paquetes_categoria_fk foreign key(id_categoria) references public.categorias(id_categoria) on delete restrict;
drop index if exists public.bundles_public_idx;
drop policy if exists "bundles public read" on public.paquetes;
drop policy if exists "bundles admin manage" on public.paquetes;
drop policy if exists "bundle items public read" on public.detalle_paquetes;
drop policy if exists "bundle items admin manage" on public.detalle_paquetes;
alter table public.paquetes drop column category;
alter table public.paquetes drop constraint if exists bundles_stock_check;
alter table public.paquetes drop column stock;
alter table public.paquetes drop constraint if exists bundles_status_check;
alter table public.paquetes add column estado_paquete text;
update public.paquetes set estado_paquete=case when estado_anterior='active' and publicado_anterior then 'disponible' else 'no_disponible' end;
alter table public.paquetes alter column estado_paquete set not null;
alter table public.paquetes alter column estado_paquete set default 'no_disponible';
alter table public.paquetes add constraint paquetes_estado_check check(estado_paquete in ('disponible','no_disponible','descontinuado'));
alter table public.paquetes drop column estado_anterior;
alter table public.paquetes drop column publicado_anterior;

create table public.historial_inventario (
  secuencia bigint generated always as identity unique,
  id_movimiento uuid primary key default gen_random_uuid(),
  id_producto uuid references public.productos(id_producto) on delete set null,
  tipo_movimiento text not null check(tipo_movimiento in ('entrada','salida','ajuste')),
  cantidad integer not null check(cantidad>=0),
  existencia_anterior integer not null check(existencia_anterior>=0),
  existencia_resultante integer not null check(existencia_resultante>=0),
  motivo_movimiento text not null,
  usuario_id uuid references public.usuarios(id_usuario) on delete set null,
  fecha_movimiento timestamptz not null default now()
);
insert into public.historial_inventario(id_movimiento,id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,usuario_id,fecha_movimiento)
select h.id_movimiento_anterior,h.id_producto,
  case when h.existencia_resultante>h.existencia_anterior then 'entrada'
       when h.existencia_resultante<h.existencia_anterior then 'salida' else 'ajuste' end,
  case when h.existencia_resultante>h.existencia_anterior then h.existencia_resultante-h.existencia_anterior
       when h.existencia_resultante<h.existencia_anterior then h.existencia_anterior-h.existencia_resultante
  else 0 end,
  h.existencia_anterior,h.existencia_resultante,'Migración de historial de inventario',h.usuario_id,h.fecha_movimiento
from public.historial_inventario_anterior h;
insert into public.historial_inventario(id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,fecha_movimiento)
select p.id_producto,'ajuste',p.stock,0,p.stock,'Existencia inicial migrada',
  greatest(clock_timestamp(),coalesce((select max(h.fecha_movimiento)+interval '1 microsecond' from public.historial_inventario h where h.id_producto=p.id_producto),clock_timestamp()))
from public.productos p
where not exists(select 1 from public.historial_inventario h where h.id_producto=p.id_producto)
   or p.stock is distinct from (select h.existencia_resultante from public.historial_inventario h
     where h.id_producto=p.id_producto order by h.fecha_movimiento desc,h.secuencia desc limit 1);

create table public.detalle_pedido_componentes (
  id_componente uuid primary key default gen_random_uuid(),
  id_detalle_pedido uuid not null references public.detalle_pedidos(id_detalle_pedido) on delete cascade,
  id_producto uuid not null references public.productos(id_producto) on delete restrict,
  cantidad integer not null check(cantidad>0),
  unique(id_detalle_pedido,id_producto)
);
insert into public.detalle_pedido_componentes(id_detalle_pedido,id_producto,cantidad)
select d.id_detalle_pedido,(j.value->>'product_id')::uuid,(j.value->>'quantity')::integer
from public.detalle_pedidos d cross join lateral jsonb_array_elements(
  case when jsonb_typeof(d.componentes)='array' and jsonb_array_length(d.componentes)>0 then d.componentes
       when d.id_producto is not null then jsonb_build_array(jsonb_build_object('product_id',d.id_producto,'quantity',1))
       else '[]'::jsonb end
) j(value)
where nullif(j.value->>'product_id','') is not null and coalesce((j.value->>'quantity')::integer,0)>0
on conflict do nothing;
alter table public.detalle_pedidos add column subtotal numeric(12,2) generated always as (cantidad*precio_unitario) stored;

-- Completa nombres de Auth y las tablas nuevas antes de retirar campos antiguos.
alter table public.productos drop column marca_anterior;
drop trigger if exists products_stock_history on public.productos;
drop function if exists public.log_product_stock_change();
drop function if exists public.create_order_and_decrease_stock(jsonb,text);
alter table public.productos drop constraint if exists products_stock_check;
alter table public.productos drop column stock;
alter table public.productos drop column imagenes_adicionales;
alter table public.categorias drop constraint if exists categories_slug_key;
alter table public.categorias drop column slug;
alter table public.resenas drop constraint if exists reviews_display_name_check;
alter table public.resenas drop column display_name;
alter table public.mensajes_contacto_legados enable row level security;
drop table public.historial_inventario_anterior;

-- Traduce las direcciones históricas guardadas en pedidos.
update public.pedidos set direccion_entrega=(coalesce(direccion_entrega,'{}'::jsonb)-
  'full_name'-'phone'-'email'-'province'-'municipality'-'sector'-'street'-'house_number'-'reference'-'instructions') ||
  jsonb_strip_nulls(jsonb_build_object(
    'nombre_completo',direccion_entrega->'full_name','telefono',direccion_entrega->'phone',
    'correo',direccion_entrega->'email','provincia',direccion_entrega->'province',
    'municipio',direccion_entrega->'municipality','sector',direccion_entrega->'sector',
    'calle',direccion_entrega->'street','numero_casa',direccion_entrega->'house_number',
    'referencia',direccion_entrega->'reference','instrucciones',direccion_entrega->'instructions'
  ))
where direccion_entrega ?| array['full_name','phone','email','province','municipality','sector','street','house_number','reference','instructions'];

alter table public.usuarios alter column id_rol set not null;
alter table public.usuarios alter column esta_activo set default true;
alter table public.usuarios alter column esta_activo set not null;
alter table public.categorias alter column nombre_categoria set not null;
alter table public.productos alter column nombre_producto set not null;
alter table public.productos alter column precio set not null;
alter table public.productos drop constraint if exists products_status_check;
alter table public.productos add constraint productos_estado_check check(estado_producto in ('active','inactive','archived'));
alter table public.detalle_pedidos drop constraint if exists order_items_one_kind_check;
alter table public.detalle_pedidos drop constraint if exists order_items_quantity_check;
alter table public.detalle_pedidos drop constraint if exists order_items_unit_price_check;
alter table public.detalle_pedidos add constraint detalle_pedidos_un_tipo_check
  check((id_producto is not null) <> (id_paquete is not null));
alter table public.detalle_pedidos add constraint detalle_pedidos_cantidad_check check(cantidad>0);
alter table public.detalle_pedidos add constraint detalle_pedidos_precio_check check(precio_unitario>=0);
-- Las FK originales a productos y paquetes sobreviven a los renombres de tabla y columna.

create index marcas_nombre_idx on public.marcas(nombre_marca);
create index imagenes_productos_producto_orden_idx on public.imagenes_productos(id_producto,orden);
create index historial_inventario_producto_fecha_idx on public.historial_inventario(id_producto,fecha_movimiento desc,secuencia desc);
create index mensajes_contacto_usuario_fecha_idx on public.mensajes_contacto(usuario_id,fecha_envio desc);
create index mensajes_contacto_estado_fecha_idx on public.mensajes_contacto(estado_mensaje,fecha_envio desc);
create index paquetes_categoria_estado_idx on public.paquetes(id_categoria,estado_paquete,fecha_creacion desc);
create index pedidos_fecha_idx on public.pedidos(fecha_creacion desc);
create index detalle_pedidos_pedido_idx on public.detalle_pedidos(id_pedido);
create index detalle_pedido_componentes_producto_idx on public.detalle_pedido_componentes(id_producto);
create index historial_pedidos_pedido_fecha_idx on public.historial_pedidos(id_pedido,fecha_cambio desc);

create or replace function public.es_administrador()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$
  select exists(
    select 1 from public.usuarios u join public.roles r using(id_rol)
    where u.id_usuario=auth.uid() and u.esta_activo and r.nombre_rol='administrador'
  );
$$;
create or replace function public.es_empleado()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$
  select exists(
    select 1 from public.usuarios u join public.roles r using(id_rol)
    where u.id_usuario=auth.uid() and u.esta_activo and r.nombre_rol='empleado'
  );
$$;
create or replace function public.es_personal()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select public.es_administrador() or public.es_empleado(); $$;
create or replace function public.usuario_activo()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from public.usuarios where id_usuario=auth.uid() and esta_activo); $$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select public.es_administrador(); $$;
create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select public.usuario_activo(); $$;
revoke all on function public.es_administrador() from public;
revoke all on function public.es_empleado() from public;
revoke all on function public.es_personal() from public;
revoke all on function public.usuario_activo() from public;
revoke all on function public.is_admin() from public;
revoke all on function public.is_active_user() from public;
grant execute on function public.es_administrador(),public.es_empleado(),public.es_personal(),public.usuario_activo(),public.is_admin(),public.is_active_user() to authenticated;
grant execute on function public.es_personal() to anon;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
begin
  insert into public.usuarios(id_usuario,id_rol,esta_activo,telefono)
  values(new.id,(select id_rol from public.roles where nombre_rol='cliente'),true,nullif(new.phone,''))
  on conflict(id_usuario) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.existencia_producto_actual(p_id_producto uuid)
returns integer language sql stable security definer set search_path=public,pg_temp
as $$
  select coalesce((select h.existencia_resultante from public.historial_inventario h
    where h.id_producto=p_id_producto order by h.fecha_movimiento desc,h.secuencia desc limit 1),0);
$$;
revoke all on function public.existencia_producto_actual(uuid) from public;
grant execute on function public.existencia_producto_actual(uuid) to anon,authenticated;

create or replace view public.vista_productos_catalogo with (security_invoker=true) as
select p.id_producto,p.id_categoria,c.nombre_categoria,p.id_marca,m.nombre_marca,
  p.nombre_producto,p.descripcion,p.precio,p.precio_referencia,
  public.existencia_producto_actual(p.id_producto) as existencia_actual,
  p.imagen_principal,
  coalesce((select array_agg(i.url_imagen order by i.orden) from public.imagenes_productos i where i.id_producto=p.id_producto),'{}'::text[]) as imagenes_adicionales,
  p.caracteristicas,p.etiqueta_oferta,p.estado_producto,p.esta_publicado,p.fecha_creacion,p.fecha_actualizacion
from public.productos p
join public.categorias c on c.id_categoria=p.id_categoria
left join public.marcas m on m.id_marca=p.id_marca;

create or replace view public.vista_paquetes_catalogo with (security_invoker=true) as
select p.id_paquete,p.id_categoria,c.nombre_categoria,p.nombre_paquete,p.descripcion,p.imagen_principal,p.precio,
  p.fecha_inicio,p.fecha_fin,p.estado_paquete,p.fecha_creacion,p.fecha_actualizacion,
  case when (select count(*) from public.detalle_paquetes d join public.productos x on x.id_producto=d.id_producto
      where d.id_paquete=p.id_paquete and x.esta_publicado and x.estado_producto='active') <>
      (select count(*) from public.detalle_paquetes d where d.id_paquete=p.id_paquete) then 0
    else coalesce((select min(floor(public.existencia_producto_actual(d.id_producto)::numeric/d.cantidad))::integer
      from public.detalle_paquetes d where d.id_paquete=p.id_paquete),0) end as unidades_disponibles
from public.paquetes p join public.categorias c on c.id_categoria=p.id_categoria;

create or replace function public.listar_resenas_publicas(p_id_producto uuid default null)
returns table(id_resena uuid,id_producto uuid,nombre_autor text,calificacion integer,comentario text,fecha_publicacion timestamptz,compra_verificada boolean)
language sql stable security definer set search_path=public,auth,pg_temp
as $$
  select r.id_resena,r.id_producto,
    coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),nullif(split_part(coalesce(u.email,''),'@',1),''),'Cliente'),
    r.calificacion,r.comentario,r.fecha_publicacion,r.compra_verificada
  from public.resenas r join auth.users u on u.id=r.usuario_id
  where r.esta_visible and (p_id_producto is null or r.id_producto=p_id_producto)
  order by r.fecha_publicacion desc;
$$;
create or replace function public.listar_resenas_administracion()
returns table(id_resena uuid,usuario_id uuid,nombre_autor text,id_producto uuid,nombre_producto text,calificacion integer,comentario text,esta_visible boolean,fecha_publicacion timestamptz,compra_verificada boolean)
language sql stable security definer set search_path=public,auth,pg_temp
as $$
  select r.id_resena,r.usuario_id,
    coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'),''),nullif(split_part(coalesce(u.email,''),'@',1),''),'Cliente'),
    r.id_producto,p.nombre_producto,r.calificacion,r.comentario,r.esta_visible,r.fecha_publicacion,r.compra_verificada
  from public.resenas r join auth.users u on u.id=r.usuario_id left join public.productos p on p.id_producto=r.id_producto
  where public.es_personal() order by r.fecha_publicacion desc;
$$;
revoke all on function public.listar_resenas_publicas(uuid) from public;
revoke all on function public.listar_resenas_administracion() from public;
grant execute on function public.listar_resenas_publicas(uuid) to anon,authenticated;
grant execute on function public.listar_resenas_administracion() to authenticated;

-- Retira todas las políticas heredadas para evitar permisos permisivos duplicados.
do $$
declare v record;
begin
  for v in select tablename,policyname from pg_policies where schemaname='public'
    and tablename=any(array['usuarios','roles','categorias','marcas','productos','imagenes_productos','paquetes',
      'detalle_paquetes','pedidos','detalle_pedidos','detalle_pedido_componentes','resenas','mensajes_contacto',
      'mensajes_contacto_legados','historial_inventario','historial_pedidos'])
  loop execute format('drop policy if exists %I on public.%I',v.policyname,v.tablename); end loop;
end;
$$;

alter table public.usuarios enable row level security;
alter table public.roles enable row level security;
alter table public.categorias enable row level security;
alter table public.marcas enable row level security;
alter table public.productos enable row level security;
alter table public.imagenes_productos enable row level security;
alter table public.paquetes enable row level security;
alter table public.detalle_paquetes enable row level security;
alter table public.pedidos enable row level security;
alter table public.detalle_pedidos enable row level security;
alter table public.detalle_pedido_componentes enable row level security;
alter table public.resenas enable row level security;
alter table public.mensajes_contacto enable row level security;
alter table public.mensajes_contacto_legados force row level security;
alter table public.historial_inventario enable row level security;
alter table public.historial_pedidos enable row level security;

revoke all on public.usuarios,public.roles,public.categorias,public.marcas,public.productos,public.imagenes_productos,
  public.paquetes,public.detalle_paquetes,public.pedidos,public.detalle_pedidos,public.detalle_pedido_componentes,
  public.resenas,public.mensajes_contacto,public.mensajes_contacto_legados,public.historial_inventario,public.historial_pedidos
from anon,authenticated;
grant select on public.categorias,public.marcas,public.productos,public.imagenes_productos,public.paquetes,public.detalle_paquetes,
  public.vista_productos_catalogo,public.vista_paquetes_catalogo to anon,authenticated;
grant select,insert,update,delete on public.productos,public.imagenes_productos,public.categorias,public.marcas,public.roles to authenticated;
grant select,insert,update,delete on public.paquetes,public.detalle_paquetes to authenticated;
grant select on public.usuarios,public.roles,public.pedidos,public.detalle_pedidos,public.detalle_pedido_componentes,
  public.resenas,public.mensajes_contacto,public.historial_inventario,public.historial_pedidos,public.mensajes_contacto_legados to authenticated;
grant insert on public.resenas,public.mensajes_contacto to authenticated;
grant update,delete on public.resenas to authenticated;
grant update(estado_mensaje,fecha_respuesta) on public.mensajes_contacto to authenticated;

create policy roles_authenticated_read on public.roles for select to authenticated using(true);
create policy roles_admin_manage on public.roles for all to authenticated using(public.es_administrador()) with check(public.es_administrador());
create policy usuarios_own_or_staff_read on public.usuarios for select to authenticated using(id_usuario=auth.uid() or public.es_personal());
create policy usuarios_admin_manage on public.usuarios for all to authenticated using(public.es_administrador()) with check(public.es_administrador());
create policy categorias_public_read on public.categorias for select to anon,authenticated using(true);
create policy categorias_admin_manage on public.categorias for all to authenticated using(public.es_administrador()) with check(public.es_administrador());
create policy marcas_public_read on public.marcas for select to anon,authenticated using(true);
create policy marcas_staff_manage on public.marcas for all to authenticated using(public.es_personal()) with check(public.es_personal());
create policy productos_public_or_staff_read on public.productos for select to anon,authenticated
  using((esta_publicado and estado_producto='active') or public.es_personal());
create policy productos_staff_manage on public.productos for all to authenticated using(public.es_personal()) with check(public.es_personal());
create policy imagenes_producto_public_or_staff_read on public.imagenes_productos for select to anon,authenticated
  using(exists(select 1 from public.productos p where p.id_producto=public.imagenes_productos.id_producto and p.esta_publicado and p.estado_producto='active') or public.es_personal());
create policy imagenes_producto_staff_manage on public.imagenes_productos for all to authenticated using(public.es_personal()) with check(public.es_personal());
create policy paquetes_public_or_staff_read on public.paquetes for select to anon,authenticated
  using((estado_paquete='disponible' and (fecha_inicio is null or fecha_inicio<=now()) and (fecha_fin is null or fecha_fin>now())) or public.es_personal());
create policy paquetes_staff_manage on public.paquetes for all to authenticated using(public.es_personal()) with check(public.es_personal());
create policy detalle_paquetes_public_or_staff_read on public.detalle_paquetes for select to anon,authenticated
  using(exists(select 1 from public.paquetes p where p.id_paquete=public.detalle_paquetes.id_paquete and
    p.estado_paquete='disponible' and (p.fecha_inicio is null or p.fecha_inicio<=now()) and (p.fecha_fin is null or p.fecha_fin>now())) or public.es_personal());
create policy detalle_paquetes_staff_manage on public.detalle_paquetes for all to authenticated using(public.es_personal()) with check(public.es_personal());
create policy pedidos_own_or_staff_read on public.pedidos for select to authenticated using((usuario_id=auth.uid() and public.usuario_activo()) or public.es_personal());
create policy detalles_own_or_staff_read on public.detalle_pedidos for select to authenticated
  using(exists(select 1 from public.pedidos p where p.id_pedido=public.detalle_pedidos.id_pedido and ((p.usuario_id=auth.uid() and public.usuario_activo()) or public.es_personal())));
create policy componentes_own_or_staff_read on public.detalle_pedido_componentes for select to authenticated
  using(exists(select 1 from public.detalle_pedidos d join public.pedidos p using(id_pedido)
    where d.id_detalle_pedido=public.detalle_pedido_componentes.id_detalle_pedido and ((p.usuario_id=auth.uid() and public.usuario_activo()) or public.es_personal())));
create policy resenas_public_or_own_or_staff_read on public.resenas for select to anon,authenticated using(esta_visible or usuario_id=auth.uid() or public.es_personal());
create policy resenas_authenticated_insert_own on public.resenas for insert to authenticated
  with check(usuario_id=auth.uid() and public.usuario_activo() and compra_verificada=false);
create policy resenas_staff_moderate on public.resenas for all to authenticated using(public.es_personal()) with check(public.es_personal());
create policy mensajes_own_or_staff_read on public.mensajes_contacto for select to authenticated using(usuario_id=auth.uid() or public.es_personal());
create policy mensajes_authenticated_insert_own on public.mensajes_contacto for insert to authenticated with check(usuario_id=auth.uid() and public.usuario_activo());
create policy mensajes_staff_update on public.mensajes_contacto for update to authenticated using(public.es_personal()) with check(public.es_personal());
create policy mensajes_legados_staff_read on public.mensajes_contacto_legados for select to authenticated using(public.es_personal());
create policy inventario_staff_read on public.historial_inventario for select to authenticated using(public.es_personal());
create policy historial_pedidos_staff_read on public.historial_pedidos for select to authenticated using(public.es_personal());

revoke all on function public.handle_new_user() from public;
revoke all on public.vista_productos_catalogo,public.vista_paquetes_catalogo from public;
grant select on public.vista_productos_catalogo,public.vista_paquetes_catalogo to anon,authenticated;

drop function if exists public.order_line_requirements(jsonb) cascade;
create function public.order_line_requirements(p_lines jsonb)
returns table(id_producto uuid,cantidad integer)
language sql stable security definer set search_path=public,pg_temp
as $$
  with lineas as (
    select x.product_id,x.bundle_id,x.quantity
    from jsonb_to_recordset(coalesce(p_lines,'[]'::jsonb)) as x(product_id uuid,bundle_id uuid,quantity integer)
  ), componentes as (
    select l.product_id,l.quantity from lineas l where l.product_id is not null
    union all
    select d.id_producto,(l.quantity*d.cantidad)::integer
    from lineas l join public.detalle_paquetes d on d.id_paquete=l.bundle_id
  )
  select c.product_id,sum(c.quantity)::integer from componentes c group by c.product_id;
$$;
revoke all on function public.order_line_requirements(jsonb) from public,anon,authenticated;

create or replace function public.registrar_movimiento_inventario(
  p_id_producto uuid,p_tipo_movimiento text,p_cantidad integer,p_motivo_movimiento text
) returns integer language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_actual integer; v_resultante integer;
begin
  if not public.es_personal() or not public.usuario_activo() then raise exception 'Solo el personal activo puede registrar inventario.' using errcode='42501'; end if;
  if p_id_producto is null or p_tipo_movimiento not in ('entrada','salida','ajuste') or p_cantidad is null or p_cantidad<0
    or (p_tipo_movimiento in ('entrada','salida') and p_cantidad=0)
    or length(trim(coalesce(p_motivo_movimiento,'')))<3 or length(p_motivo_movimiento)>500 then
    raise exception 'Tipo, cantidad o motivo de movimiento no válidos.' using errcode='22023';
  end if;
  perform 1 from public.productos where id_producto=p_id_producto for update;
  if not found then raise exception 'No se encontró el producto.' using errcode='P0002'; end if;
  v_actual:=public.existencia_producto_actual(p_id_producto);
  v_resultante:=case p_tipo_movimiento when 'entrada' then v_actual+p_cantidad
    when 'salida' then v_actual-p_cantidad else p_cantidad end;
  if v_resultante<0 then raise exception 'La salida supera la existencia actual (%).',v_actual using errcode='22023'; end if;
  insert into public.historial_inventario(id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,usuario_id,fecha_movimiento)
  values(p_id_producto,p_tipo_movimiento,case when p_tipo_movimiento='ajuste' then abs(v_resultante-v_actual) else p_cantidad end,
    v_actual,v_resultante,trim(p_motivo_movimiento),auth.uid(),clock_timestamp());
  return v_resultante;
end;
$$;
revoke all on function public.registrar_movimiento_inventario(uuid,text,integer,text) from public,anon;
grant execute on function public.registrar_movimiento_inventario(uuid,text,integer,text) to authenticated;

create or replace function public.admin_save_bundle(p_bundle jsonb,p_items jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_id uuid; v_item record; v_start timestamptz; v_end timestamptz; v_category uuid; v_state text;
begin
  if not public.es_personal() then raise exception 'Acceso denegado.' using errcode='42501'; end if;
  if p_bundle is null or jsonb_typeof(p_bundle)<>'object' or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'Completa el paquete y agrega productos.' using errcode='22023'; end if;
  if length(trim(coalesce(p_bundle->>'nombre_paquete','')))<2 or length(trim(coalesce(p_bundle->>'id_categoria','')))<1
    or coalesce((p_bundle->>'precio')::numeric,-1)<0
    or coalesce(p_bundle->>'estado_paquete','no_disponible') not in ('disponible','no_disponible','descontinuado') then
    raise exception 'Nombre, categoría, precio o estado del paquete no válidos.' using errcode='22023'; end if;
  if exists(select 1 from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer) where x.id_producto is null or x.cantidad is null or x.cantidad<1)
    or (select count(*) from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer)) <>
       (select count(distinct x.id_producto) from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer)) then
    raise exception 'Los productos del paquete deben existir y no repetirse.' using errcode='22023'; end if;
  v_category:=(p_bundle->>'id_categoria')::uuid;
  if not exists(select 1 from public.categorias where id_categoria=v_category) then raise exception 'Selecciona una categoría existente.' using errcode='P0002'; end if;
  if exists(select 1 from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer)
    where not exists(select 1 from public.productos p where p.id_producto=x.id_producto)) then raise exception 'No se encontró un producto incluido.' using errcode='P0002'; end if;
  v_start:=nullif(p_bundle->>'fecha_inicio','')::timestamptz; v_end:=nullif(p_bundle->>'fecha_fin','')::timestamptz;
  if v_start is not null and v_end is not null and v_end<=v_start then raise exception 'La fecha final debe ser posterior a la inicial.' using errcode='22023'; end if;
  v_state:=coalesce(p_bundle->>'estado_paquete','no_disponible');
  if v_state='disponible' and (p_bundle->>'precio')::numeric >=
    (select sum(coalesce(pr.precio_referencia,pr.precio)*x.cantidad) from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer)
      join public.productos pr on pr.id_producto=x.id_producto) then
    raise exception 'El precio del paquete debe ser menor que el total de sus productos.' using errcode='22023'; end if;
  if exists(select 1 from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer)
      join public.productos p on p.id_producto=x.id_producto where not p.esta_publicado or p.estado_producto<>'active') then
    raise exception 'Todos los productos incluidos deben estar publicados y activos.' using errcode='22023'; end if;
  if coalesce(p_bundle->>'id_paquete','')<>'' then
    v_id:=(p_bundle->>'id_paquete')::uuid;
    perform 1 from public.paquetes where id_paquete=v_id for update;
    if not found then raise exception 'No se encontró el paquete.' using errcode='P0002'; end if;
    update public.paquetes set nombre_paquete=trim(p_bundle->>'nombre_paquete'),descripcion=coalesce(p_bundle->>'descripcion',''),
      id_categoria=v_category,imagen_principal=nullif(p_bundle->>'imagen_principal',''),precio=(p_bundle->>'precio')::numeric,
      fecha_inicio=v_start,fecha_fin=v_end,estado_paquete=v_state,fecha_actualizacion=now() where id_paquete=v_id;
    delete from public.detalle_paquetes where id_paquete=v_id;
  else
    insert into public.paquetes(nombre_paquete,descripcion,id_categoria,imagen_principal,precio,fecha_inicio,fecha_fin,estado_paquete)
    values(trim(p_bundle->>'nombre_paquete'),coalesce(p_bundle->>'descripcion',''),v_category,nullif(p_bundle->>'imagen_principal',''),
      (p_bundle->>'precio')::numeric,v_start,v_end,v_state) returning id_paquete into v_id;
  end if;
  for v_item in select x.* from jsonb_to_recordset(p_items) x(id_producto uuid,cantidad integer) loop
    insert into public.detalle_paquetes(id_paquete,id_producto,cantidad) values(v_id,v_item.id_producto,v_item.cantidad);
  end loop;
  return v_id;
end;
$$;
revoke all on function public.admin_save_bundle(jsonb,jsonb) from public,anon;
grant execute on function public.admin_save_bundle(jsonb,jsonb) to authenticated;

create or replace function public.admin_delete_bundle(p_bundle_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp
as $$
begin
  if not public.es_personal() then raise exception 'Acceso denegado.' using errcode='42501'; end if;
  if exists(select 1 from public.detalle_pedidos where id_paquete=p_bundle_id) then
    raise exception 'El paquete aparece en pedidos. Márcalo como descontinuado para conservar el historial.' using errcode='P0001';
  end if;
  delete from public.paquetes where id_paquete=p_bundle_id;
  if not found then raise exception 'No se encontró el paquete.' using errcode='P0002'; end if;
end;
$$;
revoke all on function public.admin_delete_bundle(uuid) from public,anon;
grant execute on function public.admin_delete_bundle(uuid) to authenticated;

create or replace function public.create_order_with_inventory(
  p_lines jsonb,p_delivery_address jsonb,p_payment_method text default 'cash_on_delivery'
) returns uuid language plpgsql security definer set search_path=public,pg_temp
as $$
declare
  v_usuario uuid:=auth.uid(); v_pedido uuid; v_total numeric(12,2); v_subtotal numeric(12,2);
  v_id uuid; v_stock integer; v_necesario integer; v_detalle uuid; v_line record; v_direccion jsonb:=coalesce(p_delivery_address,'{}'::jsonb);
begin
  if v_usuario is null or not public.usuario_activo() then raise exception 'Inicia sesión con una cuenta activa para realizar el pedido.' using errcode='28000'; end if;
  if p_payment_method not in ('cash_on_delivery','paypal') then raise exception 'El método de pago no está habilitado.' using errcode='22023'; end if;
  if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 or jsonb_array_length(p_lines)>50 then
    raise exception 'El carrito está vacío o contiene demasiadas líneas.' using errcode='22023'; end if;
  if jsonb_typeof(v_direccion)<>'object' or exists(select 1 from unnest(array['nombre_completo','telefono','correo','provincia','municipio','sector','calle','numero_casa','referencia']) k
    where length(trim(coalesce(v_direccion->>k,'')))=0) then
    raise exception 'Completa nombre, teléfono, correo y dirección de entrega.' using errcode='22023'; end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
    where (x.product_id is null)=(x.bundle_id is null) or x.quantity is null or x.quantity<1 or x.quantity>99) then
    raise exception 'El carrito contiene artículos o cantidades no válidas.' using errcode='22023'; end if;
  if (select count(*) from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)) <>
     (select count(distinct (coalesce(x.product_id,x.bundle_id),x.bundle_id is not null)) from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)) then
    raise exception 'Hay líneas repetidas en el carrito.' using errcode='22023'; end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
    where x.bundle_id is not null and not exists(select 1 from public.detalle_paquetes d where d.id_paquete=x.bundle_id)) then
    raise exception 'Cada paquete debe incluir productos.' using errcode='22023'; end if;

  -- Bloqueo común: paquetes, y luego productos ordenados por identificador.
  for v_id in select x.bundle_id from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
    where x.bundle_id is not null order by x.bundle_id loop
    perform 1 from public.paquetes where id_paquete=v_id for update;
    if not found then raise exception 'No se encontró un paquete del pedido.' using errcode='P0002'; end if;
  end loop;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
    join public.paquetes p on p.id_paquete=x.bundle_id where p.estado_paquete<>'disponible'
      or (p.fecha_inicio is not null and p.fecha_inicio>now()) or (p.fecha_fin is not null and p.fecha_fin<=now())) then
    raise exception 'Uno de los paquetes ya no está disponible.' using errcode='P0001'; end if;
  for v_id in select r.id_producto from public.order_line_requirements(p_lines) r order by r.id_producto loop
    perform 1 from public.productos where id_producto=v_id for update;
    if not found then raise exception 'No se encontró un producto del pedido.' using errcode='P0002'; end if;
    select public.existencia_producto_actual(v_id) into v_stock;
    select r.cantidad into v_necesario from public.order_line_requirements(p_lines) r where r.id_producto=v_id;
    if not exists(select 1 from public.productos where id_producto=v_id and esta_publicado and estado_producto='active') or v_stock<v_necesario then
      raise exception 'Un producto incluido no está publicado o no tiene existencias suficientes.' using errcode='P0001'; end if;
  end loop;

  select sum(case when x.product_id is not null then p.precio else q.precio end*x.quantity)::numeric(12,2),
         sum(case when x.product_id is not null then coalesce(p.precio_referencia,p.precio) else l.precio_lista end*x.quantity)::numeric(12,2)
    into v_total,v_subtotal
  from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
  left join public.productos p on p.id_producto=x.product_id
  left join public.paquetes q on q.id_paquete=x.bundle_id
  left join lateral (select sum(coalesce(p2.precio_referencia,p2.precio)*d.cantidad)::numeric(12,2) precio_lista
    from public.detalle_paquetes d join public.productos p2 on p2.id_producto=d.id_producto where d.id_paquete=q.id_paquete) l on true;
  if v_total is null or (p_payment_method='paypal' and v_total<=0) then raise exception 'El total no es válido para este pago.' using errcode='22023'; end if;

  insert into public.pedidos(usuario_id,total,subtotal,monto_descuento,costo_envio,estado_pedido,metodo_pago,estado_pago,direccion_entrega,inventario_repuesto)
  values(v_usuario,v_total,v_subtotal,greatest(v_subtotal-v_total,0),0,'pending',p_payment_method,'pending',v_direccion,false)
  returning id_pedido into v_pedido;

  for v_line in select x.* from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer) loop
    if v_line.product_id is not null then
      insert into public.detalle_pedidos(id_pedido,id_producto,cantidad,precio_unitario,precio_lista)
      select v_pedido,p.id_producto,v_line.quantity,p.precio,coalesce(p.precio_referencia,p.precio)
      from public.productos p where p.id_producto=v_line.product_id returning id_detalle_pedido into v_detalle;
      insert into public.detalle_pedido_componentes(id_detalle_pedido,id_producto,cantidad)
      values(v_detalle,v_line.product_id,1);
    else
      insert into public.detalle_pedidos(id_pedido,id_paquete,cantidad,precio_unitario,precio_lista)
      select v_pedido,q.id_paquete,v_line.quantity,q.precio,
        (select sum(coalesce(p.precio_referencia,p.precio)*d.cantidad) from public.detalle_paquetes d join public.productos p on p.id_producto=d.id_producto where d.id_paquete=q.id_paquete)
      from public.paquetes q where q.id_paquete=v_line.bundle_id returning id_detalle_pedido into v_detalle;
      insert into public.detalle_pedido_componentes(id_detalle_pedido,id_producto,cantidad)
      select v_detalle,d.id_producto,d.cantidad from public.detalle_paquetes d where d.id_paquete=v_line.bundle_id;
    end if;
  end loop;

  for v_line in select r.id_producto,r.cantidad from public.order_line_requirements(p_lines) r order by r.id_producto loop
    v_stock:=public.existencia_producto_actual(v_line.id_producto);
    insert into public.historial_inventario(id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,usuario_id,fecha_movimiento)
    values(v_line.id_producto,'salida',v_line.cantidad,v_stock,v_stock-v_line.cantidad,'Reserva del pedido '||left(v_pedido::text,8),v_usuario,clock_timestamp());
  end loop;
  insert into public.historial_pedidos(id_pedido,usuario_id,tipo_cambio,cambios)
  values(v_pedido,v_usuario,'creado',jsonb_build_object('estado','pending','total',v_total,'metodo_pago',p_payment_method));
  return v_pedido;
end;
$$;
-- Elimina la firma anterior de dos argumentos para que PostgREST no encuentre
-- dos candidatos cuando p_payment_method tenga un valor por defecto.
drop function if exists public.create_order_with_inventory(jsonb,jsonb);
revoke all on function public.create_order_with_inventory(jsonb,jsonb,text) from public,anon;
grant execute on function public.create_order_with_inventory(jsonb,jsonb,text) to authenticated;

create or replace function public.admin_update_order(
  p_order_id uuid,p_status text default null,p_delivery_address jsonb default null,
  p_payment_method text default null,p_payment_status text default null,p_items jsonb default null
) returns void language plpgsql security definer set search_path=public,pg_temp
as $$
declare
  v_pedido public.pedidos%rowtype; v_estado text; v_metodo text; v_pago text; v_demandas jsonb:='{}'::jsonb;
  v_id uuid; v_line record; v_actual integer; v_disponible integer; v_anterior integer; v_nueva integer;
  v_necesaria integer; v_final integer; v_total numeric(12,2); v_subtotal numeric(12,2); v_detalle uuid;
  v_cambios jsonb:='{}'::jsonb; v_direccion jsonb;
begin
  if not public.es_personal() then raise exception 'Acceso denegado.' using errcode='42501'; end if;
  select * into v_pedido from public.pedidos where id_pedido=p_order_id for update;
  if not found then raise exception 'No se encontró el pedido.' using errcode='P0002'; end if;
  v_estado:=coalesce(p_status,v_pedido.estado_pedido);
  v_metodo:=coalesce(p_payment_method,v_pedido.metodo_pago);
  v_pago:=coalesce(p_payment_status,v_pedido.estado_pago);
  v_direccion:=coalesce(p_delivery_address,v_pedido.direccion_entrega);
  if v_estado not in ('pending','confirmed','processing','shipped','completed','cancelled') then raise exception 'Estado de pedido no válido.' using errcode='22023'; end if;
  if v_metodo not in ('paypal','card','cash_on_delivery','whatsapp') or v_pago not in ('pending','confirmed','rejected','refunded') then
    raise exception 'Método o estado de pago no válido.' using errcode='22023'; end if;
  if v_pedido.estado_pedido='cancelled' and v_estado<>'cancelled' then raise exception 'Un pedido cancelado no se puede reactivar.' using errcode='22023'; end if;
  if v_estado='cancelled' and v_pedido.estado_pedido<>'cancelled' and v_pago='confirmed' then
    raise exception 'Registra el reembolso o rechazo del pago antes de cancelar.' using errcode='22023'; end if;
  if v_metodo<>v_pedido.metodo_pago and (v_pedido.estado_pedido<>'pending' or v_pedido.estado_pago<>'pending') then
    raise exception 'El método de pago solo se cambia mientras el pedido y el pago estén pendientes.' using errcode='22023'; end if;
  if p_delivery_address is not null and (jsonb_typeof(p_delivery_address)<>'object' or length(trim(coalesce(v_direccion->>'nombre_completo','')))<2) then
    raise exception 'La dirección de entrega no es válida.' using errcode='22023'; end if;
  if v_pedido.metodo_pago='paypal' and v_pedido.estado_pago='pending' and v_estado='cancelled' and v_pedido.estado_pedido<>'cancelled' then
    raise exception 'Cancela la reserva PayPal desde el checkout para verificar el estado del pago antes de devolver el inventario.' using errcode='22023'; end if;
  if p_items is not null and (v_pedido.estado_pedido<>'pending' or v_pedido.inventario_repuesto) then
    raise exception 'Solo se editan los artículos de un pedido pendiente con inventario reservado.' using errcode='22023'; end if;
  if p_items is not null and (jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or exists(
    select 1 from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer)
    where (x.product_id is null)=(x.bundle_id is null) or x.quantity is null or x.quantity<1 or x.quantity>99)) then
    raise exception 'La lista de artículos no es válida.' using errcode='22023'; end if;
  if p_items is not null and (select count(*) from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer)) <>
    (select count(distinct (coalesce(x.product_id,x.bundle_id),x.bundle_id is not null)) from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer)) then
    raise exception 'Hay líneas repetidas en el pedido.' using errcode='22023'; end if;
  if p_items is not null and (exists(select 1 from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer)
      where x.product_id is not null and not exists(select 1 from public.productos p where p.id_producto=x.product_id and p.esta_publicado and p.estado_producto='active'))
    or exists(select 1 from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer)
      where x.bundle_id is not null and not exists(select 1 from public.paquetes p where p.id_paquete=x.bundle_id and p.estado_paquete='disponible'
       and (p.fecha_inicio is null or p.fecha_inicio<=now()) and (p.fecha_fin is null or p.fecha_fin>now())))) then
    raise exception 'Uno de los productos o paquetes ya no está disponible.' using errcode='P0001'; end if;
  if p_items is not null and exists(select 1 from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer)
    where x.bundle_id is not null and not exists(select 1 from public.detalle_paquetes d where d.id_paquete=x.bundle_id)) then
    raise exception 'Cada paquete debe incluir productos.' using errcode='22023'; end if;

  select coalesce(jsonb_object_agg(q.id_producto::text,q.cantidad),'{}'::jsonb) into v_demandas from (
    select c.id_producto,sum(c.cantidad*d.cantidad)::integer as cantidad
    from public.detalle_pedidos d join public.detalle_pedido_componentes c using(id_detalle_pedido)
    where d.id_pedido=p_order_id group by c.id_producto
  ) q;

  if p_items is not null then
    for v_id in select x.id_paquete from (
      select d.id_paquete from public.detalle_pedidos d where d.id_pedido=p_order_id and d.id_paquete is not null
      union select z.bundle_id from jsonb_to_recordset(p_items) z(product_id uuid,bundle_id uuid,quantity integer) where z.bundle_id is not null
    ) x order by x.id_paquete loop
      perform 1 from public.paquetes where id_paquete=v_id for update;
      if not found then raise exception 'No se encontró un paquete del pedido.' using errcode='P0002'; end if;
    end loop;
  end if;

  if p_items is not null or (v_estado='cancelled' and v_pedido.estado_pedido<>'cancelled' and not v_pedido.inventario_repuesto) then
    for v_id in
      select x.id_producto from (
        select key::uuid as id_producto from jsonb_each(v_demandas) where not v_pedido.inventario_repuesto
        union select r.id_producto from public.order_line_requirements(coalesce(p_items,'[]'::jsonb)) r
      ) x order by x.id_producto
    loop
      perform 1 from public.productos where id_producto=v_id for update;
      if not found then raise exception 'No se encontró un producto del pedido.' using errcode='P0002'; end if;
      v_actual:=public.existencia_producto_actual(v_id);
      v_anterior:=case when v_pedido.inventario_repuesto then 0 else coalesce((v_demandas->>v_id::text)::integer,0) end;
      if v_estado='cancelled' then v_necesaria:=0;
      elsif p_items is not null then select coalesce(r.cantidad,0) into v_necesaria from (select 1) q left join public.order_line_requirements(p_items) r on r.id_producto=v_id;
      else v_necesaria:=v_anterior; end if;
      v_disponible:=v_actual+v_anterior;
      if v_necesaria>v_disponible then raise exception 'Existencias insuficientes para completar el cambio.' using errcode='P0001'; end if;
      v_final:=v_disponible-v_necesaria;
      if v_final<>v_actual then
        insert into public.historial_inventario(id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,usuario_id,fecha_movimiento)
        values(v_id,case when v_final<v_actual then 'salida' else 'entrada' end,abs(v_final-v_actual),v_actual,v_final,
          'Ajuste por edición o cancelación del pedido '||left(p_order_id::text,8),auth.uid(),clock_timestamp());
      end if;
    end loop;
  end if;

  if p_items is not null then
    delete from public.detalle_pedidos where id_pedido=p_order_id;
    for v_line in select x.* from jsonb_to_recordset(p_items) x(product_id uuid,bundle_id uuid,quantity integer) loop
      if v_line.product_id is not null then
        insert into public.detalle_pedidos(id_pedido,id_producto,cantidad,precio_unitario,precio_lista)
        select p_order_id,p.id_producto,v_line.quantity,p.precio,coalesce(p.precio_referencia,p.precio) from public.productos p where p.id_producto=v_line.product_id
        returning id_detalle_pedido into v_detalle;
        insert into public.detalle_pedido_componentes(id_detalle_pedido,id_producto,cantidad) values(v_detalle,v_line.product_id,1);
      else
        insert into public.detalle_pedidos(id_pedido,id_paquete,cantidad,precio_unitario,precio_lista)
        select p_order_id,p.id_paquete,v_line.quantity,p.precio,
          (select sum(coalesce(pr.precio_referencia,pr.precio)*dp.cantidad) from public.detalle_paquetes dp join public.productos pr on pr.id_producto=dp.id_producto where dp.id_paquete=p.id_paquete)
        from public.paquetes p where p.id_paquete=v_line.bundle_id returning id_detalle_pedido into v_detalle;
        insert into public.detalle_pedido_componentes(id_detalle_pedido,id_producto,cantidad)
        select v_detalle,dp.id_producto,dp.cantidad from public.detalle_paquetes dp where dp.id_paquete=v_line.bundle_id;
      end if;
    end loop;
    select sum(precio_unitario*cantidad)::numeric(12,2),sum(precio_lista*cantidad)::numeric(12,2) into v_total,v_subtotal
    from public.detalle_pedidos where id_pedido=p_order_id;
    v_cambios:=v_cambios||jsonb_build_object('articulos',true,'total',jsonb_build_object('anterior',v_pedido.total,'nuevo',v_total));
  else v_total:=v_pedido.total; v_subtotal:=v_pedido.subtotal; end if;

  if v_estado<>v_pedido.estado_pedido then v_cambios:=v_cambios||jsonb_build_object('estado_pedido',jsonb_build_object('anterior',v_pedido.estado_pedido,'nuevo',v_estado)); end if;
  if v_metodo<>v_pedido.metodo_pago then v_cambios:=v_cambios||jsonb_build_object('metodo_pago',jsonb_build_object('anterior',v_pedido.metodo_pago,'nuevo',v_metodo)); end if;
  if v_pago<>v_pedido.estado_pago then v_cambios:=v_cambios||jsonb_build_object('estado_pago',jsonb_build_object('anterior',v_pedido.estado_pago,'nuevo',v_pago)); end if;
  if p_delivery_address is not null and p_delivery_address<>v_pedido.direccion_entrega then v_cambios:=v_cambios||jsonb_build_object('direccion_entrega','actualizada'); end if;
  update public.pedidos set estado_pedido=v_estado,metodo_pago=v_metodo,estado_pago=v_pago,direccion_entrega=v_direccion,
    total=v_total,subtotal=v_subtotal,monto_descuento=greatest(v_subtotal-v_total,0),
    inventario_repuesto=(inventario_repuesto or v_estado='cancelled'),fecha_actualizacion=now()
  where id_pedido=p_order_id;
  if v_cambios<>'{}'::jsonb then
    insert into public.historial_pedidos(id_pedido,usuario_id,tipo_cambio,cambios) values(p_order_id,auth.uid(),'actualizacion_administrativa',v_cambios);
  end if;
end;
$$;
revoke all on function public.admin_update_order(uuid,text,jsonb,text,text,jsonb) from public,anon;
grant execute on function public.admin_update_order(uuid,text,jsonb,text,text,jsonb) to authenticated;

create or replace function public.admin_delete_order(p_order_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_pedido public.pedidos%rowtype; v_line record; v_actual integer;
begin
  if not public.es_personal() then raise exception 'Acceso denegado.' using errcode='42501'; end if;
  select * into v_pedido from public.pedidos where id_pedido=p_order_id for update;
  if not found then raise exception 'No se encontró el pedido.' using errcode='P0002'; end if;
  if v_pedido.estado_pedido not in ('pending','cancelled') or v_pedido.estado_pago in ('confirmed','refunded') then
    raise exception 'Solo se eliminan pedidos pendientes o cancelados sin pagos confirmados ni reembolsados.' using errcode='22023'; end if;
  if v_pedido.metodo_pago='paypal' and v_pedido.estado_pago='pending' then
    raise exception 'Cancela primero la reserva de PayPal para comprobar el estado del pago y liberar el inventario.' using errcode='22023'; end if;
  if not v_pedido.inventario_repuesto then
    for v_line in select c.id_producto,sum(c.cantidad*d.cantidad)::integer as cantidad
      from public.detalle_pedidos d join public.detalle_pedido_componentes c using(id_detalle_pedido)
      where d.id_pedido=p_order_id group by c.id_producto order by c.id_producto loop
      perform 1 from public.productos where id_producto=v_line.id_producto for update;
      if not found then raise exception 'No se encontró un producto del pedido para devolver su existencia.' using errcode='P0002'; end if;
      v_actual:=public.existencia_producto_actual(v_line.id_producto);
      insert into public.historial_inventario(id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,usuario_id,fecha_movimiento)
      values(v_line.id_producto,'entrada',v_line.cantidad,v_actual,v_actual+v_line.cantidad,'Devolución al eliminar pedido '||left(p_order_id::text,8),auth.uid(),clock_timestamp());
    end loop;
  end if;
  delete from public.pedidos where id_pedido=p_order_id;
end;
$$;
revoke all on function public.admin_delete_order(uuid) from public,anon;
grant execute on function public.admin_delete_order(uuid) to authenticated;

create or replace function public.cancel_pending_paypal_order(p_order_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp
as $$
declare v_pedido public.pedidos%rowtype; v_line record; v_actual integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Acceso denegado.' using errcode='42501'; end if;
  if p_user_id is null then raise exception 'Usuario no válido.' using errcode='22023'; end if;
  select * into v_pedido from public.pedidos where id_pedido=p_order_id and usuario_id=p_user_id for update;
  if not found then raise exception 'No se encontró el pedido.' using errcode='P0002'; end if;
  if v_pedido.metodo_pago<>'paypal' or v_pedido.estado_pedido<>'pending' or v_pedido.estado_pago<>'pending' or v_pedido.inventario_repuesto then
    raise exception 'El pedido no tiene una reserva PayPal pendiente que se pueda cancelar.' using errcode='22023'; end if;
  for v_line in select c.id_producto,sum(c.cantidad*d.cantidad)::integer as cantidad
    from public.detalle_pedidos d join public.detalle_pedido_componentes c using(id_detalle_pedido)
    where d.id_pedido=p_order_id group by c.id_producto order by c.id_producto loop
    perform 1 from public.productos where id_producto=v_line.id_producto for update;
    if not found then raise exception 'No se encontró un producto del pedido para devolver su existencia.' using errcode='P0002'; end if;
    v_actual:=public.existencia_producto_actual(v_line.id_producto);
    insert into public.historial_inventario(id_producto,tipo_movimiento,cantidad,existencia_anterior,existencia_resultante,motivo_movimiento,usuario_id,fecha_movimiento)
    values(v_line.id_producto,'entrada',v_line.cantidad,v_actual,v_actual+v_line.cantidad,'Cancelación de reserva PayPal '||left(p_order_id::text,8),p_user_id,clock_timestamp());
  end loop;
  update public.pedidos set estado_pedido='cancelled',estado_pago='rejected',inventario_repuesto=true,fecha_actualizacion=now()
    where id_pedido=p_order_id;
  insert into public.historial_pedidos(id_pedido,usuario_id,tipo_cambio,cambios)
  values(p_order_id,p_user_id,'paypal_cancelado',jsonb_build_object('estado_pedido','cancelled','estado_pago','rejected'));
end;
$$;
revoke all on function public.cancel_pending_paypal_order(uuid,uuid) from public,anon,authenticated;
grant execute on function public.cancel_pending_paypal_order(uuid,uuid) to service_role;

commit;
