CREATE OR REPLACE FUNCTION public.admin_get_order_move_cycles(p_order_id uuid)
 RETURNS TABLE(cycle_id uuid, cycle_name text, cutoff_at timestamp with time zone, order_day date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current_cycle uuid;
  v_user_id uuid;
  v_status public.order_status;
begin
  perform public.assert_active_admin();

  select o.cycle_id, o.user_id, o.status
  into v_current_cycle, v_user_id, v_status
  from public.orders o
  where o.id = p_order_id;

  if not found then
    raise exception 'Pedido no encontrado';
  end if;

  return query
  select
    oc.id,
    oc.name,
    oc.cutoff_at,
    oc.order_day
  from public.order_cycles oc
  where oc.active = true
    and (v_status = 'confirmed' or oc.cutoff_at >= now())
    and not exists(select 1 from public.delivery_cycles dc where dc.cycle_id=oc.id and dc.archived_at is not null)
    and oc.id is distinct from v_current_cycle
    and not exists (
      select 1
      from public.orders x
      where x.user_id = v_user_id
        and x.cycle_id = oc.id
        and x.id <> p_order_id
        and x.status <> 'cancelled'
        and (
          x.status <> 'draft'
          or exists (
            select 1
            from public.order_items xi
            where xi.order_id = x.id
          )
        )
    )
  order by oc.order_day desc, oc.cutoff_at desc;
end;
$function$


CREATE OR REPLACE FUNCTION public.admin_move_order(p_order_id uuid, p_cycle_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS TABLE(order_id uuid, old_cycle_id uuid, old_cycle_name text, new_cycle_id uuid, new_cycle_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_status public.order_status;
  v_user_id uuid;
  v_old_cycle_id uuid;
  v_old_cycle_name text;
  v_new_cycle_name text;
  v_reason text := nullif(btrim(coalesce(p_reason,'')), '');
  v_conflict_order_id uuid;
  v_conflict_status public.order_status;
  v_conflict_has_items boolean := false;
begin
  perform public.assert_active_admin();

  select o.status, o.user_id, o.cycle_id, oc.name
  into v_status, v_user_id, v_old_cycle_id, v_old_cycle_name
  from public.orders o
  left join public.order_cycles oc on oc.id = o.cycle_id
  where o.id = p_order_id
  for update of o;

  if not found then
    raise exception 'Pedido no encontrado';
  end if;

  if v_status not in ('confirmed','reopened') then
    raise exception 'Solo puedes mover pedidos confirmados o reabiertos';
  end if;

  if p_cycle_id is null then
    raise exception 'Selecciona un corte destino';
  end if;

  if p_cycle_id = v_old_cycle_id then
    raise exception 'El pedido ya pertenece a ese corte';
  end if;

  select oc.name
  into v_new_cycle_name
  from public.order_cycles oc
  where oc.id = p_cycle_id
    and oc.active = true
    and (v_status = 'confirmed' or oc.cutoff_at >= now())
    and not exists (select 1 from public.delivery_cycles dc where dc.cycle_id=oc.id and dc.archived_at is not null);

  if not found then
    raise exception 'El corte destino no está disponible, fue archivado o requiere un pedido confirmado';
  end if;

  if exists (select 1 from public.delivery_cycles dc where dc.cycle_id=v_old_cycle_id and dc.archived_at is not null) then
    raise exception 'No se puede mover un pedido de un corte archivado';
  end if;
  if exists (select 1 from public.delivery_items di join public.order_items oi on oi.id=di.order_item_id where oi.order_id=p_order_id) then
    raise exception 'Este pedido tiene entregas registradas. No se puede mover sin perder su seguimiento.';
  end if;

  select x.id, x.status,
         exists(select 1 from public.order_items xi where xi.order_id = x.id)
  into v_conflict_order_id, v_conflict_status, v_conflict_has_items
  from public.orders x
  where x.user_id = v_user_id
    and x.cycle_id = p_cycle_id
    and x.id <> p_order_id
    and x.status <> 'cancelled'
  order by
    case x.status when 'confirmed' then 1 when 'reopened' then 2 when 'draft' then 3 else 4 end,
    x.updated_at desc
  limit 1
  for update;

  if v_conflict_order_id is not null then
    if v_conflict_status = 'draft' and not v_conflict_has_items then
      update public.orders
      set status = 'cancelled',
          cancelled_at = now(),
          cancelled_by = auth.uid(),
          cancel_reason = 'Borrador vacío sustituido automáticamente al mover otro pedido a este corte',
          updated_at = now()
      where id = v_conflict_order_id;

      insert into public.order_events(order_id, actor_user_id, event_type, note)
      values (
        v_conflict_order_id,
        auth.uid(),
        'cancelled',
        'Borrador vacío cancelado automáticamente para permitir mover otro pedido al mismo corte'
      );
    else
      raise exception 'Este usuario ya tiene un pedido con contenido en el corte destino. Revísalo antes de mover este pedido.';
    end if;
  end if;

  update public.orders
  set cycle_id = p_cycle_id,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_events(order_id, actor_user_id, event_type, note)
  values (
    p_order_id,
    auth.uid(),
    'moved',
    concat_ws(
      ' · ',
      'Corte: ' || coalesce(v_old_cycle_name,'Sin corte') || ' → ' || v_new_cycle_name,
      v_reason
    )
  );

  return query
  select p_order_id, v_old_cycle_id, v_old_cycle_name, p_cycle_id, v_new_cycle_name;
end;
$function$


create or replace function public.admin_add_order_items(p_cycle_id uuid,p_user_id uuid,p_items jsonb,p_request_id uuid)
returns table(order_id uuid,folio text,added_perfumes bigint,added_samples bigint)
language plpgsql security definer set search_path=''
as $$
declare
 v_order public.orders%rowtype;
 v_day date; v_item jsonb; v_pid uuid; v_qty integer; v_samples integer; v_category text;
 v_pres public.unisex_presentation; v_note text; v_id uuid; v_folio text; v_units bigint:=0; v_samples_total bigint:=0;
 v_marker text:='Captura administrativa · solicitud '||p_request_id::text;
begin
 perform public.assert_active_admin();
 if p_request_id is null or p_cycle_id is null or p_user_id is null then raise exception 'Selecciona corte y cuenta'; end if;
 if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Agrega perfumes al pedido'; end if;
 if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>200 then raise exception 'Agrega entre 1 y 200 líneas'; end if;
 -- Serialize retries of the same request and edits to this account.
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 if not exists(select 1 from public.profiles p where p.id=p_user_id and p.status='active') then raise exception 'Selecciona una cuenta activa'; end if;
 perform 1 from public.profiles p where p.id=p_user_id for update;
 select c.order_day into v_day from public.order_cycles c where c.id=p_cycle_id and c.active for update;
 if not found then raise exception 'Corte no disponible'; end if;
 perform 1 from public.delivery_cycles dc where dc.cycle_id=p_cycle_id for update;
 if exists(select 1 from public.delivery_cycles dc where dc.cycle_id=p_cycle_id and dc.archived_at is not null) then raise exception 'El corte está archivado; no se agregarán pedidos'; end if;
 select o.id,o.folio into v_id,v_folio from public.order_events e join public.orders o on o.id=e.order_id
 where e.actor_user_id=auth.uid() and e.note=v_marker and o.user_id=p_user_id and o.cycle_id=p_cycle_id limit 1;
 if found then return query select v_id,v_folio,0::bigint,0::bigint; return; end if;
 -- Validate every line before allocating a folio or writing anything.
 for v_item in select value from jsonb_array_elements(p_items) loop
   v_pid:=(v_item->>'perfume_id')::uuid;
   if coalesce(v_item->>'quantity','') !~ '^[0-9]{1,4}$' or coalesce(v_item->>'sample_quantity','') !~ '^[0-9]{1,4}$' then raise exception 'Cantidades inválidas'; end if;
   v_qty:=(v_item->>'quantity')::integer; v_samples:=(v_item->>'sample_quantity')::integer;
   if v_qty<1 or v_qty>999 or v_samples>999 then raise exception 'Cantidad fuera del rango permitido'; end if;
   select lower(p.category) into v_category from public.perfumes p join public.perfume_keys k on k.perfume_id=p.id
   where p.id=v_pid and p.active and p.availability_status='available' and btrim(k.code)<>'';
   if not found then raise exception 'Hay un perfume no disponible o sin clave'; end if;
   v_pres:=nullif(v_item->>'presentation','')::public.unisex_presentation;
   if (v_category='unisex' and v_pres is null) or (v_category<>'unisex' and v_pres is not null) then raise exception 'Presentación inválida'; end if;
   if length(coalesce(v_item->>'customer_note',''))>500 then raise exception 'La nota es demasiado larga'; end if;
   v_units:=v_units+v_qty;v_samples_total:=v_samples_total+v_samples;
 end loop;
 select o.* into v_order from public.orders o where o.user_id=p_user_id and o.cycle_id=p_cycle_id and o.status<>'cancelled' for update;
 if found then
   if v_order.status<>'confirmed' and (v_order.status<>'draft' or exists(select 1 from public.order_items i where i.order_id=v_order.id)) then raise exception 'La cuenta tiene un pedido en edición en este corte. Confírmalo antes de agregar líneas.'; end if;
   v_id:=v_order.id;
   v_folio:=coalesce(v_order.folio,'PRV-'||to_char(v_day,'YYYYMMDD')||'-'||lpad(nextval('public.order_folio_seq')::text,6,'0'));
   if v_order.status='draft' then update public.orders set status='confirmed',folio=v_folio,confirmed_at=now(),updated_at=now() where id=v_id;
   else update public.orders set updated_at=now() where id=v_id; end if;
 else
   v_folio:='PRV-'||to_char(v_day,'YYYYMMDD')||'-'||lpad(nextval('public.order_folio_seq')::text,6,'0');
   insert into public.orders(user_id,cycle_id,status,folio,confirmed_at) values(p_user_id,p_cycle_id,'confirmed',v_folio,now()) returning id into v_id;
 end if;
 -- New line IDs preserve any existing delivery assignments.
 insert into public.order_items(order_id,perfume_id,quantity,sample_quantity,presentation,customer_note)
 select v_id,(x->>'perfume_id')::uuid,(x->>'quantity')::integer,(x->>'sample_quantity')::integer,nullif(x->>'presentation','')::public.unisex_presentation,nullif(btrim(x->>'customer_note'),'')
 from jsonb_array_elements(p_items) x;
 insert into public.order_events(order_id,actor_user_id,event_type,note) values(v_id,auth.uid(),'confirmed',v_marker);
 return query select v_id,v_folio,v_units,v_samples_total;
end;$$;
revoke all on function public.admin_add_order_items(uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.admin_add_order_items(uuid,uuid,jsonb,uuid) to authenticated;
