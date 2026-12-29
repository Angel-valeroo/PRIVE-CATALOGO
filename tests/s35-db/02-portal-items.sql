-- LOCAL: versiones vigentes en producción (leídas el 2026-12-29) que no están en sql/.
drop function if exists public.portal_add_order_item(uuid,uuid,integer,integer,text);
drop function if exists public.portal_update_order_item(uuid,integer,integer,text);
create or replace function public.portal_add_order_item(p_order_id uuid, p_perfume_id uuid, p_quantity integer, p_sample_quantity integer default 0, p_customer_note text default null, p_presentation public.unisex_presentation default null)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare
  v_item_id uuid;
  v_category text;
begin
  if auth.uid() is null then
    raise exception 'Usuario no autenticado';
  end if;

  if coalesce(p_quantity, 0) < 1 then
    raise exception 'La cantidad debe ser mayor a cero';
  end if;

  if coalesce(p_sample_quantity, 0) < 0 then
    raise exception 'Las muestras no pueden ser negativas';
  end if;

  if not exists (
    select 1
    from public.orders o
    where o.id = p_order_id
      and o.user_id = auth.uid()
      and o.status in ('draft', 'reopened')
  ) then
    raise exception 'Este pedido no está disponible para edición';
  end if;

  select p.category
  into v_category
  from public.perfumes p
  where p.id = p_perfume_id
    and p.active = true;

  if v_category is null then
    raise exception 'Perfume no disponible';
  end if;

  if lower(v_category) = 'unisex' then
    if p_presentation is null then
      raise exception
        'Este perfume es Unisex. Selecciona Caballero o Dama';
    end if;
  else
    if p_presentation is not null then
      raise exception
        'La presentación Caballero/Dama solo aplica a perfumes Unisex';
    end if;
  end if;

  insert into public.order_items (
    order_id,
    perfume_id,
    quantity,
    sample_quantity,
    customer_note,
    presentation
  )
  values (
    p_order_id,
    p_perfume_id,
    p_quantity,
    coalesce(p_sample_quantity, 0),
    nullif(btrim(coalesce(p_customer_note, '')), ''),
    p_presentation
  )
  returning id
  into v_item_id;

  update public.orders
  set updated_at = now()
  where id = p_order_id;

  return v_item_id;
end;
$function$;
create or replace function public.portal_update_order_item(p_item_id uuid, p_quantity integer, p_sample_quantity integer default 0, p_customer_note text default null, p_presentation public.unisex_presentation default null)
returns void language plpgsql security definer set search_path to 'public' as $function$
declare
  v_order_id uuid;
  v_category text;
begin
  if auth.uid() is null then
    raise exception 'Usuario no autenticado';
  end if;

  if coalesce(p_quantity, 0) < 1 then
    raise exception 'La cantidad debe ser mayor a cero';
  end if;

  if coalesce(p_sample_quantity, 0) < 0 then
    raise exception 'Las muestras no pueden ser negativas';
  end if;

  select
    oi.order_id,
    p.category
  into
    v_order_id,
    v_category
  from public.order_items oi
  join public.orders o
    on o.id = oi.order_id
  join public.perfumes p
    on p.id = oi.perfume_id
  where oi.id = p_item_id
    and o.user_id = auth.uid()
    and o.status in ('draft', 'reopened');

  if v_order_id is null then
    raise exception 'Esta línea no está disponible para edición';
  end if;

  if lower(v_category) = 'unisex' then
    if p_presentation is null then
      raise exception
        'Este perfume es Unisex. Selecciona Caballero o Dama';
    end if;
  else
    if p_presentation is not null then
      raise exception
        'La presentación Caballero/Dama solo aplica a perfumes Unisex';
    end if;
  end if;

  update public.order_items
  set
    quantity = p_quantity,
    sample_quantity = coalesce(p_sample_quantity, 0),
    customer_note =
      nullif(btrim(coalesce(p_customer_note, '')), ''),
    presentation = p_presentation,
    updated_at = now()
  where id = p_item_id;

  update public.orders
  set updated_at = now()
  where id = v_order_id;
end;
$function$;
create or replace function public.get_or_create_editable_order()
returns table(order_id uuid, status public.order_status, created_at timestamptz)
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_order_id uuid;
  v_status public.order_status;
  v_created_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Usuario no autenticado';
  end if;

  select
    o.id,
    o.status,
    o.created_at
  into
    v_order_id,
    v_status,
    v_created_at
  from public.orders as o
  where o.user_id = auth.uid()
    and o.status in ('draft', 'reopened')
  order by o.created_at desc
  limit 1;

  if v_order_id is null then
    insert into public.orders as new_order (
      user_id,
      status
    )
    values (
      auth.uid(),
      'draft'
    )
    returning
      new_order.id,
      new_order.status,
      new_order.created_at
    into
      v_order_id,
      v_status,
      v_created_at;
  end if;

  return query
  select
    v_order_id,
    v_status,
    v_created_at;
end;
$function$;
