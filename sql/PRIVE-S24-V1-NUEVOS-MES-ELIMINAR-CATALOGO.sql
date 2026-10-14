-- PRIVÉ S24 V1 · Descubre lo nuevo + eliminar/restaurar del catálogo
-- Ejecutar una sola vez en Supabase SQL Editor.

-- 1) Lista pública mensual de perfumes agregados. No expone claves privadas.
create or replace function public.get_public_monthly_arrivals(p_month date default current_date)
returns table (
  month_start date,
  perfume_id uuid,
  perfume_name text,
  designer text,
  category text,
  image_url text,
  added_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select date_trunc('month', coalesce(p_month,current_date)::timestamp)::date as month_start
  )
  select
    b.month_start,
    p.id,
    p.name,
    p.designer,
    p.category::text,
    p.image_url,
    p.created_at
  from bounds b
  join public.perfumes p
    on p.active = true
   and p.created_at >= (b.month_start::timestamp at time zone 'America/Mexico_City')
   and p.created_at < ((b.month_start + interval '1 month')::timestamp at time zone 'America/Mexico_City')
  order by p.created_at desc, p.designer nulls last, p.name;
$$;

revoke all on function public.get_public_monthly_arrivals(date) from public;
grant execute on function public.get_public_monthly_arrivals(date) to anon, authenticated;
comment on function public.get_public_monthly_arrivals(date) is
'Perfumes activos agregados durante el mes solicitado. Público y seguro: no devuelve claves privadas.';

-- 2) Baja lógica segura del catálogo. Conserva perfume, clave, perfiles y pedidos históricos.
create or replace function public.admin_set_perfume_catalog_active(
  p_perfume_id uuid,
  p_active boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Usuario no autenticado';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
      and p.status = 'active'
  ) then
    raise exception 'Acceso exclusivo para administrador';
  end if;

  if not exists (select 1 from public.perfumes p where p.id = p_perfume_id) then
    raise exception 'Perfume no encontrado';
  end if;

  update public.perfumes
  set active = coalesce(p_active,false),
      updated_at = now()
  where id = p_perfume_id;

  return coalesce(p_active,false);
end;
$$;

revoke all on function public.admin_set_perfume_catalog_active(uuid,boolean) from public;
grant execute on function public.admin_set_perfume_catalog_active(uuid,boolean) to authenticated;
comment on function public.admin_set_perfume_catalog_active(uuid,boolean) is
'Quita o restaura un perfume del catálogo sin borrar historial de pedidos ni claves operativas.';

-- Verificación rápida
select
  to_regprocedure('public.get_public_monthly_arrivals(date)') is not null as monthly_arrivals_ready,
  to_regprocedure('public.admin_set_perfume_catalog_active(uuid,boolean)') is not null as catalog_active_rpc_ready;
