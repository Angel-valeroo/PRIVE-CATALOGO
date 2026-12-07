-- Staged only. Read-only export scoped to active admin and selected confirmed orders.
begin;
create or replace function public.admin_labeling_report(p_cycle_id uuid,p_order_ids uuid[])
returns table(total_quantity bigint,perfume_name text,perfume_code text,presentation public.unisex_presentation,total_samples bigint)
language plpgsql stable security definer set search_path=''
as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.status='active') then
   raise exception 'Acceso exclusivo para administrador activo' using errcode='42501';
 end if;
 if p_cycle_id is null or coalesce(cardinality(p_order_ids),0)=0 or cardinality(p_order_ids)>1000 or array_position(p_order_ids,null::uuid) is not null then
   raise exception 'Selecciona pedidos válidos';
 end if;
 if (select count(distinct o.id) from public.orders o where o.id=any(p_order_ids) and o.cycle_id=p_cycle_id and o.status='confirmed') <> (select count(distinct x) from unnest(p_order_ids) x) then
   raise exception 'La selección cambió o contiene pedidos ajenos al corte. Actualiza el listado.';
 end if;
 -- Never silently omit a selected item with a missing key.
 if exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id left join public.perfume_keys k on k.perfume_id=i.perfume_id where o.cycle_id=p_cycle_id and o.status='confirmed' and o.id=any(p_order_ids) and (k.code is null or btrim(k.code)='')) then
   raise exception 'Hay perfumes sin clave en la selección. Revisa el catálogo antes de imprimir.';
 end if;
 return query select sum(i.quantity)::bigint,p.name,k.code,i.presentation,sum(i.sample_quantity)::bigint
 from public.orders o join public.order_items i on i.order_id=o.id
 join public.perfumes p on p.id=i.perfume_id join public.perfume_keys k on k.perfume_id=p.id
 where o.cycle_id=p_cycle_id and o.status='confirmed' and o.id=any(p_order_ids)
 group by p.id,p.name,k.code,i.presentation
 having sum(i.quantity)>0 or sum(i.sample_quantity)>0;
end;$$;
revoke all on function public.admin_labeling_report(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.admin_labeling_report(uuid,uuid[]) to authenticated;
commit;
