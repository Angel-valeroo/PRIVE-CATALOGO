-- S25 V1.3: admin-only aggregated analytics. Apply only at release.
begin;
create or replace function public.admin_sales_analytics()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id=auth.uid() and role='admin' and status='active'
  ) then raise exception 'Acceso exclusivo para administrador activo' using errcode='42501'; end if;
  with base as (
    select to_char(o.confirmed_at at time zone 'America/Monterrey','YYYY-MM') as month,
      o.id as order_id,o.user_id,coalesce(nullif(pr.alias,''),pr.full_name,'Sin nombre') as distributor,
      p.id as perfume_id,p.name,p.designer,lower(p.category) as category,
      coalesce(i.presentation::text,'') as presentation,
      extract(isodow from c.order_day)::int as weekday,
      coalesce(i.quantity,0) as units,coalesce(i.sample_quantity,0) as samples
    from public.orders o join public.order_items i on i.order_id=o.id
    join public.perfumes p on p.id=i.perfume_id
    left join public.profiles pr on pr.id=o.user_id
    left join public.order_cycles c on c.id=o.cycle_id
    where o.status='confirmed' and o.confirmed_at is not null
  ), grouped as (
    select month,user_id,distributor,perfume_id,name,designer,category,presentation,weekday,
      sum(units) as units,sum(samples) as samples
    from base group by month,user_id,distributor,perfume_id,name,designer,category,presentation,weekday
  ), order_counts as (
    select month,user_id,distributor,count(distinct order_id) as orders from base group by month,user_id,distributor
  )
  select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(grouped)) from grouped),'[]'::jsonb),
    'orders',coalesce((select jsonb_agg(to_jsonb(oc)) from order_counts oc),'[]'::jsonb)) into result;
  return result;
end;
$$;
revoke all on function public.admin_sales_analytics() from public,anon,authenticated;
grant execute on function public.admin_sales_analytics() to authenticated;
commit;
