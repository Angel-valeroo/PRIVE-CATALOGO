-- S28 V1: cantidades reales y entregas parciales tras editar pedidos.
-- Migración aditiva: deja RPCs anteriores intactos para producción S27.
-- No modifica órdenes, cantidades, notas, stock de catálogo ni marcas de entregado.
begin;

-- Cantidad que se marcó en el momento de la entrega, no la cantidad actual
-- de la línea (que podría aumentar después).
alter table public.delivery_items add column if not exists delivered_units integer check (delivered_units > 0);

-- Captura las cantidades conforme a la lógica histórica de las claves.
create or replace function public.delivery_legacy_units_v28(p_key text, p_quantity integer, p_samples integer, p_note text)
returns integer language sql immutable set search_path = ''
as $$
 select case
  when p_key ~ ':sample:[0-9]+$' then 1
  when p_key ~ ':samples$' then greatest(coalesce(p_samples,0),0)
  when p_key ~ ':client:[0-9]+$' then coalesce((
   select least(coalesce(substring(t.token from '\(\s*(\d+)\s*\)\s*$')::numeric,1),greatest(coalesce(p_quantity,0),0))::integer
   from regexp_split_to_table(coalesce(p_note,''), '\s*[,;\n]+\s*') with ordinality t(token, pos)
   where t.pos::text=substring(p_key from ':client:([0-9]+)$')
  ),0)
  when p_key ~ ':(perfume|note-review|stock)$' then greatest(coalesce(p_quantity,0),0)
  else 0 end;
$$;
revoke all on function public.delivery_legacy_units_v28(text,integer,integer,text) from public,anon,authenticated;

-- Solo rellena metadatos de marcas históricas (no cambia quién, cuándo o qué se marcó).
-- Las marcas que ya tenían foto de unidades nunca se recalculan.
update public.delivery_items di
set delivered_units = nullif(public.delivery_legacy_units_v28(di.assignment_key,oi.quantity,oi.sample_quantity,oi.customer_note),0)
from public.order_items oi
where oi.id=di.order_item_id and di.delivered_units is null;

-- Si un administrador sigue usando S27, congela también las cantidades de sus nuevas marcas.
create or replace function public.capture_delivery_units_v28()
returns trigger language plpgsql set search_path = ''
as $$
begin
 if new.delivered_units is null then
   select nullif(public.delivery_legacy_units_v28(new.assignment_key,oi.quantity,oi.sample_quantity,oi.customer_note),0)
   into new.delivered_units from public.order_items oi where oi.id=new.order_item_id;
 end if;
 return new;
end;
$$;
revoke all on function public.capture_delivery_units_v28() from public,anon,authenticated;
drop trigger if exists capture_delivery_units_v28 on public.delivery_items;
create trigger capture_delivery_units_v28 before insert or update on public.delivery_items
for each row execute function public.capture_delivery_units_v28();

-- Regla pura y testeable para la nota. Un cliente = toda la cantidad.
-- Varios: 1 por nombre o (N) explícito; el resto es Stock. Si no cuadra, no se ocultan unidades.
create or replace function public.delivery_note_quantities_v28(p_quantity integer,p_note text)
returns table(note_pos integer,client_name text,quantity integer,kind text)
language sql immutable set search_path = ''
as $$
 with tokens as (
  select t.pos::integer as pos, nullif(btrim(regexp_replace(t.token,'\s*\(\s*\d+\s*\)\s*$','')),'') as name,
   coalesce(substring(t.token from '\(\s*(\d+)\s*\)\s*$')::numeric,1) as qty
  from regexp_split_to_table(coalesce(p_note,''),'\s*[,;\n]+\s*') with ordinality t(token,pos)
  where btrim(t.token)<>''
 ), totals as (
  select count(*) as n, count(*) filter (where name is not null and qty>0) as valid_n, coalesce(sum(qty),0) as assigned
  from tokens
 ), config as (
  select greatest(coalesce(p_quantity,0),0) as q, n, valid_n, assigned,
   (n>0 and n<>valid_n) or (n>1 and assigned>greatest(coalesce(p_quantity,0),0)) as review
  from totals
 )
 select t.pos,t.name,case when c.n=1 then c.q else t.qty::integer end,'direct_client'::text
 from tokens t cross join config c
 where not c.review and c.q>0 and t.name is not null and t.qty>0
 union all
 select 0,'Stock',case when c.n=0 then c.q else (c.q-c.assigned)::integer end,'admin_stock'
 from config c where not c.review and c.q>0 and (c.n=0 or (c.n>1 and c.assigned<c.q))
 union all
 select 0,'REVISAR NOTA',c.q,'admin_note_review'
 from config c where c.review and c.q>0;
$$;
revoke all on function public.delivery_note_quantities_v28(integer,text) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.admin_delivery_assignments_v28(p_cycle_id uuid)
 RETURNS TABLE(delivery_key text, order_item_id uuid, order_id uuid, folio text, confirmed_at timestamp with time zone, distributor_id uuid, distributor_name text, distributor_alias text, perfume_id uuid, perfume_name text, perfume_code text, presentation public.unisex_presentation, quantity integer, sample_quantity integer, customer_note text, delivery_recipient text, delivery_kind text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with base as (
    select
      oi.id as order_item_id,
      o.id as order_id,
      o.folio,
      o.confirmed_at,
      o.user_id as distributor_id,
      pr.full_name as distributor_name,
      pr.alias as distributor_alias,
      p.id as perfume_id,
      p.name as perfume_name,
      pk.code as perfume_code,
      oi.presentation,
      greatest(coalesce(oi.quantity,0),0)::integer as quantity,
      greatest(coalesce(oi.sample_quantity,0),0)::integer as sample_quantity,
      nullif(trim(coalesce(oi.customer_note,'')), '') as customer_note,
      (o.user_id = auth.uid()) as is_current_admin_order
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    join public.profiles pr on pr.id = o.user_id
    join public.perfumes p on p.id = oi.perfume_id
    join public.perfume_keys pk on pk.perfume_id = p.id
    where o.cycle_id = p_cycle_id
      and o.status = 'confirmed'
  ),

  -- PERFUMES DE DISTRIBUIDORES: siguen consolidados.
  distributor_perfumes as (
    select
      b.order_item_id::text || ':perfume' as delivery_key,
      b.order_item_id, b.order_id, b.folio, b.confirmed_at,
      b.distributor_id, b.distributor_name, b.distributor_alias,
      b.perfume_id, b.perfume_name, b.perfume_code, b.presentation,
      b.quantity,
      0::integer as sample_quantity,
      null::text as customer_note,
      coalesce(nullif(b.distributor_alias,''), b.distributor_name, 'Distribuidor') as delivery_recipient,
      'distributor_perfume'::text as delivery_kind
    from base b
    where not b.is_current_admin_order
      and b.quantity > 0
  ),

  -- MUESTRAS DE DISTRIBUIDORES: UNA FILA POR CADA MUESTRA.
  distributor_samples as (
    select
      b.order_item_id::text || ':sample:' || gs.n::text as delivery_key,
      b.order_item_id, b.order_id, b.folio, b.confirmed_at,
      b.distributor_id, b.distributor_name, b.distributor_alias,
      b.perfume_id, b.perfume_name, b.perfume_code, b.presentation,
      0::integer as quantity,
      1::integer as sample_quantity,
      null::text as customer_note,
      coalesce(nullif(b.distributor_alias,''), b.distributor_name, 'Distribuidor') as delivery_recipient,
      'distributor_sample'::text as delivery_kind
    from base b
    cross join lateral generate_series(1, b.sample_quantity) as gs(n)
    where not b.is_current_admin_order
      and b.sample_quantity > 0
  ),

  -- Cuenta admin: todas las unidades se reflejan, incluso sin nota.
  admin_clients as (
    select
      b.order_item_id::text ||
        case v.kind when 'direct_client' then ':client:' || v.note_pos::text
                    when 'admin_stock' then ':stock' else ':note-review' end as delivery_key,
      b.order_item_id,b.order_id,b.folio,b.confirmed_at,
      b.distributor_id,b.distributor_name,b.distributor_alias,
      b.perfume_id,b.perfume_name,b.perfume_code,b.presentation,
      v.quantity,0::integer as sample_quantity,
      case when v.kind='admin_note_review' then b.customer_note else v.client_name end as customer_note,
      v.client_name as delivery_recipient,v.kind as delivery_kind
    from base b
    cross join lateral public.delivery_note_quantities_v28(b.quantity,b.customer_note) v
    where b.is_current_admin_order
  ),

  -- MUESTRAS DE LA CUENTA ADMIN: UNA FILA POR CADA MUESTRA.
  admin_samples as (
    select
      b.order_item_id::text || ':sample:' || gs.n::text as delivery_key,
      b.order_item_id, b.order_id, b.folio, b.confirmed_at,
      b.distributor_id, b.distributor_name, b.distributor_alias,
      b.perfume_id, b.perfume_name, b.perfume_code, b.presentation,
      0::integer as quantity,
      1::integer as sample_quantity,
      null::text as customer_note,
      'Mi pedido'::text as delivery_recipient,
      'admin_sample'::text as delivery_kind
    from base b
    cross join lateral generate_series(1, b.sample_quantity) as gs(n)
    where b.is_current_admin_order
      and b.sample_quantity > 0
  )

  select * from distributor_perfumes
  union all
  select * from distributor_samples
  union all
  select * from admin_clients

  union all
  select * from admin_samples;
$function$
;
revoke all on function public.admin_delivery_assignments_v28(uuid) from public,anon,authenticated;

-- Devuelve las unidades entregadas y las pendientes por separado cuando
-- aumentaron la cantidad de una línea ya entregada. Mantiene la clave histórica.
create or replace function public.admin_delivery_status_v28(p_cycle_id uuid)
returns table(
 delivery_key text,order_item_id uuid,order_id uuid,folio text,confirmed_at timestamptz,
 distributor_id uuid,distributor_name text,distributor_alias text,perfume_id uuid,perfume_name text,
 perfume_code text,presentation public.unisex_presentation,quantity integer,sample_quantity integer,
 customer_note text,delivery_recipient text,delivery_kind text,delivered boolean,delivered_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
 select a.delivery_key || case when not u.done and n.done_units>0 then ':pending' else '' end,
 a.order_item_id,a.order_id,a.folio,a.confirmed_at,a.distributor_id,a.distributor_name,a.distributor_alias,
 a.perfume_id,a.perfume_name,a.perfume_code,a.presentation,
 case when a.quantity>0 then u.units else 0 end,
 case when a.sample_quantity>0 then u.units else 0 end,
 a.customer_note,a.delivery_recipient,a.delivery_kind,u.done,
 case when u.done then di.delivered_at else null end
 from public.admin_delivery_assignments_v28(p_cycle_id) a
 left join public.delivery_items di on di.assignment_key=a.delivery_key and di.order_item_id=a.order_item_id
 cross join lateral (select least(a.quantity+a.sample_quantity,coalesce(di.delivered_units,0))::integer as done_units) n
 cross join lateral (values (n.done_units,true),(a.quantity+a.sample_quantity-n.done_units,false)) u(units,done)
 where u.units>0;
$$;
revoke all on function public.admin_delivery_status_v28(uuid) from public,anon,authenticated;

create or replace function public.admin_get_delivery_items_v28(p_cycle_id uuid)
returns table(
 delivery_key text,order_item_id uuid,order_id uuid,folio text,confirmed_at timestamptz,
 distributor_id uuid,distributor_name text,distributor_alias text,perfume_id uuid,perfume_name text,
 perfume_code text,presentation public.unisex_presentation,quantity integer,sample_quantity integer,
 customer_note text,delivery_recipient text,delivery_kind text,delivered boolean,delivered_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
 perform public.assert_active_admin();
 if not exists(select 1 from public.delivery_cycles dc where dc.cycle_id=p_cycle_id and dc.archived_at is null) then
  raise exception 'Primero inicia las entregas de este corte';
 end if;
 return query select s.* from public.admin_delivery_status_v28(p_cycle_id) s
 order by s.distributor_alias,s.distributor_name,s.perfume_name,s.delivery_recipient,s.delivery_key;
end;
$$;
revoke all on function public.admin_get_delivery_items_v28(uuid) from public,anon,authenticated;
grant execute on function public.admin_get_delivery_items_v28(uuid) to authenticated;

create or replace function public.admin_get_delivery_cycles_v28()
returns table(
 cycle_id uuid,cycle_name text,cutoff_at timestamptz,order_day date,confirmed_orders bigint,
 total_perfumes bigint,total_samples bigint,pending_perfumes bigint,pending_samples bigint,
 delivered_perfumes bigint,delivered_samples bigint,activated_at timestamptz,archived_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
 perform public.assert_active_admin();
 return query
 with cycles as (
  select oc.id,oc.name,oc.cutoff_at,oc.order_day,dc.activated_at,dc.archived_at,
    count(distinct o.id)::bigint as orders_count,coalesce(sum(oi.quantity),0)::bigint as perfumes,
    coalesce(sum(oi.sample_quantity),0)::bigint as samples
  from public.order_cycles oc join public.orders o on o.cycle_id=oc.id and o.status='confirmed'
  join public.order_items oi on oi.order_id=o.id
  left join public.delivery_cycles dc on dc.cycle_id=oc.id
  where dc.archived_at is null
  group by oc.id,oc.name,oc.cutoff_at,oc.order_day,dc.activated_at,dc.archived_at
 )
 select c.id,c.name,c.cutoff_at,c.order_day,c.orders_count,c.perfumes,c.samples,
  coalesce(sum(s.quantity) filter(where not s.delivered),0)::bigint,
  coalesce(sum(s.sample_quantity) filter(where not s.delivered),0)::bigint,
  coalesce(sum(s.quantity) filter(where s.delivered),0)::bigint,
  coalesce(sum(s.sample_quantity) filter(where s.delivered),0)::bigint,
  c.activated_at,c.archived_at
 from cycles c left join lateral public.admin_delivery_status_v28(c.id) s on true
 group by c.id,c.name,c.cutoff_at,c.order_day,c.orders_count,c.perfumes,c.samples,c.activated_at,c.archived_at
 order by coalesce(c.activated_at,c.cutoff_at) desc nulls last;
end;
$$;
revoke all on function public.admin_get_delivery_cycles_v28() from public,anon,authenticated;
grant execute on function public.admin_get_delivery_cycles_v28() to authenticated;

-- Se validan las cantidades visibles contra las actuales antes de marcar:
-- si el pedido cambió mientras estaba abierto, se pide actualizar.
create or replace function public.admin_set_delivery_units_v28(
 p_delivery_keys text[],p_order_item_ids uuid[],p_units integer[],p_delivered boolean
) returns integer language plpgsql security definer set search_path = ''
as $$
declare
 v_count integer:=coalesce(cardinality(p_delivery_keys),0);
 v_i integer; v_cycle uuid; v_first_cycle uuid; v_base_key text;
 v_row record; v_total integer:=0;
begin
 perform public.assert_active_admin();
 if v_count<1 or v_count>250 or cardinality(p_order_item_ids) is distinct from v_count
    or cardinality(p_units) is distinct from v_count or p_delivered is null then
  raise exception 'Selección de entregas inválida';
 end if;
 if (select count(distinct x) from unnest(p_delivery_keys) as t(x))<>v_count then
  raise exception 'Selección duplicada';
 end if;
 -- Serializa las marcas y las ediciones de una misma línea. El orden fijo evita interbloqueos.
 perform oi.id from public.order_items oi where oi.id=any(p_order_item_ids) order by oi.id for update;
 for v_i in 1..v_count loop
  select o.cycle_id into v_cycle from public.order_items oi join public.orders o on o.id=oi.order_id
   where oi.id=p_order_item_ids[v_i] and o.status='confirmed';
  if v_cycle is null or (v_first_cycle is not null and v_first_cycle<>v_cycle) or not exists(
    select 1 from public.delivery_cycles dc where dc.cycle_id=v_cycle and dc.archived_at is null
  ) then raise exception 'El corte de entregas cambió. Actualiza la pantalla.'; end if;
  v_first_cycle:=v_cycle;
  select s.* into v_row from public.admin_delivery_status_v28(v_cycle) s
   where s.delivery_key=p_delivery_keys[v_i] and s.order_item_id=p_order_item_ids[v_i]
     and s.delivered=(not p_delivered);
  if not found or p_units[v_i] is distinct from v_row.quantity+v_row.sample_quantity then
    raise exception 'Las cantidades cambiaron. Actualiza los pendientes antes de marcar.';
  end if;
  v_base_key:=regexp_replace(p_delivery_keys[v_i],':pending$','');
  if p_delivered then
   insert into public.delivery_items(order_item_id,assignment_key,delivered_at,delivered_by,delivered_units)
    values(p_order_item_ids[v_i],v_base_key,now(),auth.uid(),p_units[v_i])
   on conflict(assignment_key) do update set
    delivered_units=coalesce(public.delivery_items.delivered_units,0)+excluded.delivered_units,
    delivered_at=excluded.delivered_at,delivered_by=excluded.delivered_by;
  else
   delete from public.delivery_items di where di.assignment_key=v_base_key and di.order_item_id=p_order_item_ids[v_i];
  end if;
  v_total:=v_total+p_units[v_i];
 end loop;
 return v_total;
end;
$$;
revoke all on function public.admin_set_delivery_units_v28(text[],uuid[],integer[],boolean) from public,anon,authenticated;
grant execute on function public.admin_set_delivery_units_v28(text[],uuid[],integer[],boolean) to authenticated;

create or replace function public.admin_archive_delivery_cycle_v28(p_cycle_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
 perform public.assert_active_admin();
 perform dc.cycle_id from public.delivery_cycles dc where dc.cycle_id=p_cycle_id and dc.archived_at is null for update;
 if not found then raise exception 'El ciclo de entregas no está activo'; end if;
 if exists(select 1 from public.admin_delivery_status_v28(p_cycle_id) s where not s.delivered) then
  raise exception 'Todavía hay perfumes o muestras pendientes';
 end if;
 -- Conserva el comportamiento previo de archivado: solo elimina el seguimiento logístico.
 delete from public.delivery_items di using public.order_items oi,public.orders o
 where di.order_item_id=oi.id and oi.order_id=o.id and o.cycle_id=p_cycle_id;
 update public.delivery_cycles dc set archived_at=now(),archived_by=auth.uid() where dc.cycle_id=p_cycle_id;
end;
$$;
revoke all on function public.admin_archive_delivery_cycle_v28(uuid) from public,anon,authenticated;
grant execute on function public.admin_archive_delivery_cycle_v28(uuid) to authenticated;
commit;
