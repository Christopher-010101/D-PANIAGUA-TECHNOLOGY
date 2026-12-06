-- Quita la función antigua de dos argumentos que colisiona con la firma actual.
-- Ejecutar una vez en Supabase > SQL Editor; no elimina pedidos ni datos.
begin;

do $$
begin
  if to_regprocedure('public.create_order_with_inventory(jsonb,jsonb,text)') is null then
    raise exception 'No se encontró la función actual de tres argumentos; no se eliminó ninguna firma.';
  end if;
end;
$$;

drop function if exists public.create_order_with_inventory(jsonb,jsonb);
notify pgrst, 'reload schema';

commit;
