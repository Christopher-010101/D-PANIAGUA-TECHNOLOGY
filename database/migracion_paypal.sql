-- Checkout de PayPal: precio/inventario se validan en PostgreSQL y el proveedor
-- se confirma desde una Supabase Edge Function. Importes PayPal se guardan aparte
-- porque el catálogo de la tienda usa DOP y Orders v2 cobra en USD.

alter table public.orders
  add column if not exists paypal_order_id text,
  add column if not exists payment_reference text,
  add column if not exists payment_currency text not null default 'DOP',
  add column if not exists payment_amount numeric(12,2),
  add column if not exists payment_exchange_rate numeric(14,8);

create unique index if not exists orders_paypal_order_id_uidx
  on public.orders(paypal_order_id) where paypal_order_id is not null;

-- Reemplaza la firma anterior con una variante que conserva el checkout contra
-- entrega y permite reservar inventario para una orden PayPal pendiente.
drop function if exists public.create_order_with_inventory(jsonb,jsonb);
create or replace function public.create_order_with_inventory(
  p_lines jsonb,
  p_delivery_address jsonb,
  p_payment_method text default 'cash_on_delivery'
) returns uuid language plpgsql security definer set search_path=public
as $$
declare
  v_user_id uuid := auth.uid();
  v_order_id uuid;
  v_total numeric(12,2);
  v_subtotal numeric(12,2);
  v_pid uuid;
  v_product public.products%rowtype;
  v_line record;
  v_addr jsonb := coalesce(p_delivery_address,'{}'::jsonb);
begin
  if v_user_id is null then raise exception 'Debes iniciar sesión para realizar el pedido.' using errcode='28000'; end if;
  if not public.is_active_user() then raise exception 'La cuenta no está activa para realizar pedidos.' using errcode='42501'; end if;
  if p_payment_method not in ('cash_on_delivery','paypal') then raise exception 'Método de pago no habilitado.' using errcode='22023'; end if;
  if p_lines is null or jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'El carrito está vacío.' using errcode='22023'; end if;
  if jsonb_typeof(v_addr)<>'object' or exists(select 1 from unnest(array['full_name','phone','email','province','municipality','sector','street','house_number','reference']) k where length(trim(coalesce(v_addr->>k,'')))=0) then
    raise exception 'Completa nombre, teléfono, correo y dirección de entrega.' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
      where (x.product_id is null)=(x.bundle_id is null) or x.quantity is null or x.quantity<1) then
    raise exception 'El carrito contiene artículos o cantidades no válidas.' using errcode='22023';
  end if;
  if (select count(*) from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)) <>
     (select count(distinct (coalesce(x.product_id,x.bundle_id),x.bundle_id is not null)) from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)) then
    raise exception 'Hay líneas repetidas en el carrito.' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
      where x.bundle_id is not null and not exists(select 1 from public.bundle_items bi where bi.bundle_id=x.bundle_id)) then
    raise exception 'Cada combo debe incluir al menos un producto.' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
      where x.product_id is not null and not exists(select 1 from public.products p where p.id=x.product_id and p.is_published)) or
     exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
      where x.bundle_id is not null and not exists(select 1 from public.bundles b where b.id=x.bundle_id and b.is_published and b.status='active'
        and b.stock>=x.quantity and (b.starts_at is null or b.starts_at<=now()) and (b.ends_at is null or b.ends_at>now()))) then
    raise exception 'Un producto o combo ya no está disponible.' using errcode='P0001';
  end if;

  -- Orden de bloqueo común con las operaciones de administración: combos y luego productos.
  for v_pid in select x.bundle_id from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
      where x.bundle_id is not null order by x.bundle_id loop
    perform 1 from public.bundles where id=v_pid for update;
    if not found then raise exception 'No se encontró un combo del pedido.' using errcode='P0002'; end if;
  end loop;
  if exists(select 1 from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
      join public.bundles b on b.id=x.bundle_id
      where b.stock<x.quantity or not b.is_published or b.status<>'active'
        or (b.starts_at is not null and b.starts_at>now()) or (b.ends_at is not null and b.ends_at<=now())) then
    raise exception 'No hay suficientes combos disponibles.' using errcode='P0001';
  end if;
  for v_pid in select r.product_id from public.order_line_requirements(p_lines) r order by r.product_id loop
    select * into v_product from public.products where id=v_pid for update;
    if not found or not v_product.is_published or v_product.status<>'active' then
      raise exception 'Un producto incluido ya no está disponible.' using errcode='P0001';
    end if;
    if v_product.stock < (select r.quantity from public.order_line_requirements(p_lines) r where r.product_id=v_pid) then
      raise exception 'Existencias insuficientes para "%".',v_product.name using errcode='P0001';
    end if;
  end loop;

  select sum(case when x.product_id is not null then p.price else b.price end*x.quantity)::numeric(12,2)
    into v_total from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
    left join public.products p on p.id=x.product_id left join public.bundles b on b.id=x.bundle_id;
  if v_total is null then raise exception 'No se pudo calcular el total.' using errcode='22023'; end if;
  if p_payment_method='paypal' and v_total<=0 then raise exception 'PayPal requiere un total mayor que cero.' using errcode='22023'; end if;
  select sum(case when x.product_id is not null then coalesce(p.compare_at_price,p.price) else bi.list_price end*x.quantity)::numeric(12,2)
    into v_subtotal from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer)
    left join public.products p on p.id=x.product_id left join public.bundles b on b.id=x.bundle_id
    left join lateral (select sum(p2.price*bi2.quantity)::numeric(12,2) list_price from public.bundle_items bi2
      join public.products p2 on p2.id=bi2.product_id where bi2.bundle_id=b.id) bi on true;

  insert into public.orders(user_id,total,subtotal,discount_amount,shipping_cost,status,payment_method,payment_status,delivery_address,inventory_released)
    values(v_user_id,v_total,v_subtotal,greatest(v_subtotal-v_total,0),0,'pending',p_payment_method,'pending',v_addr,false)
    returning id into v_order_id;
  for v_line in select x.* from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer) loop
    if v_line.product_id is not null then
      insert into public.order_items(order_id,product_id,quantity,unit_price,list_price,components)
        select v_order_id,p.id,v_line.quantity,p.price,coalesce(p.compare_at_price,p.price),jsonb_build_array(jsonb_build_object('product_id',p.id,'quantity',1))
        from public.products p where p.id=v_line.product_id;
    else
      insert into public.order_items(order_id,bundle_id,quantity,unit_price,list_price,components)
        select v_order_id,b.id,v_line.quantity,b.price,
          (select sum(p.price*bi.quantity)::numeric(12,2) from public.bundle_items bi join public.products p on p.id=bi.product_id where bi.bundle_id=b.id),
          (select jsonb_agg(jsonb_build_object('product_id',bi.product_id,'quantity',bi.quantity)) from public.bundle_items bi where bi.bundle_id=b.id)
        from public.bundles b where b.id=v_line.bundle_id;
    end if;
  end loop;
  update public.products p set stock=p.stock-r.quantity,updated_at=now()
    from public.order_line_requirements(p_lines) r where p.id=r.product_id;
  update public.bundles b set stock=b.stock-x.quantity,updated_at=now()
    from jsonb_to_recordset(p_lines) x(product_id uuid,bundle_id uuid,quantity integer) where b.id=x.bundle_id;
  insert into public.order_history(order_id,changed_by,change_type,changes)
    values(v_order_id,v_user_id,'created',jsonb_build_object('status','pending','total',v_total,'payment_method',p_payment_method));
  return v_order_id;
end;
$$;
revoke all on function public.create_order_with_inventory(jsonb,jsonb,text) from public,anon;
grant execute on function public.create_order_with_inventory(jsonb,jsonb,text) to authenticated;

create or replace function public.cancel_pending_paypal_order(p_order_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path=public
as $$
declare
  v_caller_role text := coalesce(auth.role(),'');
  v_order public.orders%rowtype;
  v_line record;
begin
  if v_caller_role<>'service_role' then raise exception 'Acceso denegado.' using errcode='42501'; end if;
  if p_user_id is null then raise exception 'Usuario no válido.' using errcode='22023'; end if;
  select * into v_order from public.orders where id=p_order_id and user_id=p_user_id for update;
  if not found then raise exception 'No se encontró el pedido.' using errcode='P0002'; end if;
  if v_order.payment_method<>'paypal' or v_order.status<>'pending' or v_order.payment_status<>'pending' or v_order.inventory_released then
    raise exception 'El pedido no tiene un pago PayPal pendiente que se pueda cancelar.' using errcode='22023';
  end if;

  for v_line in
    select bundle_id as id from public.order_items
    where order_id=p_order_id and bundle_id is not null group by bundle_id order by bundle_id
  loop
    perform 1 from public.bundles where id=v_line.id for update;
    if not found then raise exception 'No se encontró un combo del pedido para devolver sus existencias.' using errcode='P0002'; end if;
  end loop;
  for v_line in
    select c.product_id as id
    from public.order_items oi
    cross join lateral jsonb_to_recordset(oi.components) c(product_id uuid,quantity integer)
    where oi.order_id=p_order_id group by c.product_id order by c.product_id
  loop
    perform 1 from public.products where id=v_line.id for update;
    if not found then raise exception 'No se encontró un producto del pedido para devolver sus existencias.' using errcode='P0002'; end if;
  end loop;
  update public.products p set stock=p.stock+q.quantity,updated_at=now()
  from (
    select c.product_id,sum(c.quantity*oi.quantity)::integer as quantity
    from public.order_items oi
    cross join lateral jsonb_to_recordset(oi.components) c(product_id uuid,quantity integer)
    where oi.order_id=p_order_id group by c.product_id
  ) q where p.id=q.product_id;
  update public.bundles b set stock=b.stock+q.quantity,updated_at=now()
  from (
    select bundle_id,sum(quantity)::integer as quantity
    from public.order_items where order_id=p_order_id and bundle_id is not null group by bundle_id
  ) q where b.id=q.bundle_id;
  update public.orders
  set status='cancelled',payment_status='rejected',inventory_released=true
  where id=p_order_id;
  insert into public.order_history(order_id,changed_by,change_type,changes)
  values(p_order_id,p_user_id,'paypal_cancelled',jsonb_build_object('status','cancelled','payment_status','rejected'));
end;
$$;
revoke all on function public.cancel_pending_paypal_order(uuid,uuid) from public,anon,authenticated;
grant execute on function public.cancel_pending_paypal_order(uuid,uuid) to service_role;

comment on column public.orders.payment_amount is 'Monto confirmado por el proveedor, en payment_currency.';
comment on column public.orders.payment_exchange_rate is 'DOP por una unidad de payment_currency, fijada al iniciar PayPal.';
comment on column public.orders.paypal_order_id is 'ID de la orden PayPal creado por la Edge Function; nunca se recibe como total confiable del cliente.';
