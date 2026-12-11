CREATE OR REPLACE FUNCTION public.admin_get_order_move_cycles(p_order_id uuid)
 RETURNS TABLE(cycle_id uuid, cycle_name text, cutoff_at timestamp with time zone, order_day date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current_cycle uuid;
  v_user_id uuid;
begin
  perform public.assert_active_admin();

  select o.cycle_id, o.user_id
  into v_current_cycle, v_user_id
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
    and oc.cutoff_at >= now()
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
  order by oc.cutoff_at asc;
end;
$function$;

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
    and oc.cutoff_at >= now();

  if not found then
    raise exception 'El corte destino no está disponible o ya cerró';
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

  delete from public.delivery_items di
  using public.order_items oi
  where oi.order_id = p_order_id
    and di.order_item_id = oi.id;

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
$function$;
