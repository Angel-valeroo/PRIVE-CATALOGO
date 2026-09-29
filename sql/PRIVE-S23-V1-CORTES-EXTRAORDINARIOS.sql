-- PRIVÉ · S23 V1 · Cortes extraordinarios
-- Permite crear cortes excepcionales sin alterar el calendario regular.
-- Los pedidos siguen usando orders/order_items normales, por lo que cuentan en Top,
-- reportes, historial y logística exactamente igual que cualquier otro corte.

reset role;

-- 1) Metadatos del corte.
alter table public.order_cycles
  add column if not exists cycle_type text not null default 'regular',
  add column if not exists reason text,
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

alter table public.order_cycles
  drop constraint if exists order_cycles_cycle_type_check;
alter table public.order_cycles
  add constraint order_cycles_cycle_type_check
  check (cycle_type in ('regular','extraordinary'));

-- Antes order_day era único globalmente. Eso impediría tener un corte extraordinario
-- el mismo día de pedido que un corte regular. Conservamos unicidad solamente para
-- los cortes regulares.
alter table public.order_cycles
  drop constraint if exists order_cycles_order_day_unique;

drop index if exists public.order_cycles_regular_order_day_unique_idx;
create unique index order_cycles_regular_order_day_unique_idx
  on public.order_cycles(order_day)
  where cycle_type = 'regular';

create index if not exists order_cycles_open_cutoff_idx
  on public.order_cycles(active, cutoff_at);

-- Una cuenta puede tener un pedido por corte. Los cancelados no bloquean una
-- restauración/recreación administrativa.
create unique index if not exists orders_one_live_per_user_cycle_idx
  on public.orders(user_id, cycle_id)
  where cycle_id is not null and status <> 'cancelled';

-- 2) Crear corte extraordinario desde Admin.
create or replace function public.admin_create_extraordinary_cycle(
  p_order_day date,
  p_cutoff_at timestamptz,
  p_reason text default null
)
returns table (
  cycle_id uuid,
  cycle_name text,
  order_day date,
  cutoff_at timestamptz,
  cycle_type text,
  reason text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_name text;
  v_reason text := nullif(btrim(coalesce(p_reason,'')), '');
begin
  perform public.assert_active_admin();

  if p_order_day is null then
    raise exception 'Selecciona la fecha del pedido / surtido';
  end if;
  if p_cutoff_at is null or p_cutoff_at <= now() then
    raise exception 'El cierre del corte debe estar en el futuro';
  end if;
  if length(coalesce(v_reason,'')) > 240 then
    raise exception 'El motivo no puede exceder 240 caracteres';
  end if;
  if exists (
    select 1 from public.order_cycles oc
    where oc.active = true
      and abs(extract(epoch from (oc.cutoff_at - p_cutoff_at))) < 60
      and oc.cycle_type = 'extraordinary'
  ) then
    raise exception 'Ya existe un corte extraordinario con esa hora de cierre';
  end if;

  v_name := 'Corte extraordinario · ' ||
            to_char(p_cutoff_at at time zone 'America/Mexico_City', 'DD/MM/YYYY HH24:MI');

  insert into public.order_cycles(name, order_day, cutoff_at, active, cycle_type, reason, created_by)
  values (v_name, p_order_day, p_cutoff_at, true, 'extraordinary', v_reason, auth.uid())
  returning id into v_id;

  return query
  select oc.id, oc.name, oc.order_day, oc.cutoff_at, oc.cycle_type, oc.reason
  from public.order_cycles oc
  where oc.id = v_id;
end;
$$;

revoke all on function public.admin_create_extraordinary_cycle(date,timestamptz,text) from public;
grant execute on function public.admin_create_extraordinary_cycle(date,timestamptz,text) to authenticated;

-- 3) Dashboard Admin: expone tipo y motivo para distinguir la excepción.
drop function if exists public.get_admin_cycles_dashboard();
create function public.get_admin_cycles_dashboard()
returns table (
  cycle_id uuid,
  cycle_name text,
  order_day date,
  cutoff_at timestamptz,
  is_open boolean,
  confirmed_orders bigint,
  reseller_count bigint,
  total_perfumes bigint,
  total_samples bigint,
  cycle_type text,
  reason text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.assert_active_admin();

  return query
  select
    oc.id,
    oc.name,
    oc.order_day,
    oc.cutoff_at,
    (oc.active = true and oc.cutoff_at >= now()),
    count(distinct o.id)::bigint,
    count(distinct o.user_id)::bigint,
    coalesce(sum(oi.quantity),0)::bigint,
    coalesce(sum(oi.sample_quantity),0)::bigint,
    oc.cycle_type,
    oc.reason
  from public.order_cycles oc
  left join public.orders o
    on o.cycle_id = oc.id and o.status = 'confirmed'
  left join public.order_items oi on oi.order_id = o.id
  where oc.active = true
  group by oc.id, oc.name, oc.order_day, oc.cutoff_at, oc.active, oc.cycle_type, oc.reason
  order by oc.cutoff_at asc;
end;
$$;
revoke all on function public.get_admin_cycles_dashboard() from public;
grant execute on function public.get_admin_cycles_dashboard() to authenticated;

-- 4) Portal: el corte operativo es SIEMPRE el abierto que cierra primero.
-- Esto permite que un extraordinario conviva con el viernes regular. Un pedido
-- confirmado del viernes no bloquea un nuevo pedido del extraordinario.
drop function if exists public.get_portal_current_order();
create function public.get_portal_current_order()
returns table (
  order_id uuid,
  db_status public.order_status,
  ui_status text,
  editable boolean,
  folio text,
  cycle_id uuid,
  cycle_name text,
  cutoff_at timestamptz,
  order_day date,
  reopened_at timestamptz,
  total_perfumes bigint,
  total_samples bigint,
  cycle_type text,
  cycle_reason text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_cycle public.order_cycles%rowtype;
  v_target public.order_cycles%rowtype;
  v_total_perfumes bigint := 0;
  v_total_samples bigint := 0;
begin
  if v_uid is null then raise exception 'Usuario no autenticado'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id=v_uid and p.status='active' and p.role in ('reseller','distributor','admin')
  ) then raise exception 'Cuenta no activa o sin acceso al portal'; end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  -- Las reaperturas administrativas conservan prioridad.
  select o.* into v_order
  from public.orders o
  where o.user_id=v_uid and o.status='reopened'
  order by o.reopened_at desc nulls last, o.updated_at desc
  limit 1;

  if v_order.id is null then
    select oc.* into v_target
    from public.order_cycles oc
    where oc.active=true and oc.cutoff_at >= now()
    order by oc.cutoff_at asc
    limit 1;

    if v_target.id is not null then
      -- ¿Ya existe pedido para ESTE corte? No miramos otros cortes abiertos.
      select o.* into v_order
      from public.orders o
      where o.user_id=v_uid
        and o.cycle_id=v_target.id
        and o.status in ('confirmed','draft')
      order by case when o.status='confirmed' then 0 else 1 end, o.updated_at desc
      limit 1;

      -- Si había un borrador para un corte posterior, el nuevo corte más próximo
      -- lo absorbe. Esto cubre el caso de crear la excepción después de que el
      -- distribuidor ya abrió su carrito, pero antes de confirmarlo.
      if v_order.id is null then
        select o.* into v_order
        from public.orders o
        where o.user_id=v_uid and o.status='draft'
        order by o.updated_at desc
        limit 1;

        if v_order.id is not null then
          update public.orders
          set cycle_id=v_target.id, updated_at=now()
          where id=v_order.id
          returning * into v_order;
        end if;
      end if;

      if v_order.id is null then
        insert into public.orders(user_id,status,cycle_id)
        values(v_uid,'draft',v_target.id)
        returning * into v_order;
      end if;
    else
      -- Mantiene compatibilidad si por alguna razón no hay cortes futuros.
      select o.* into v_order
      from public.orders o
      where o.user_id=v_uid and o.status='draft'
      order by o.updated_at desc
      limit 1;
      if v_order.id is null then
        insert into public.orders(user_id,status)
        values(v_uid,'draft') returning * into v_order;
      end if;
    end if;
  end if;

  if v_order.cycle_id is not null then
    select oc.* into v_cycle from public.order_cycles oc where oc.id=v_order.cycle_id;
  elsif v_target.id is not null then
    v_cycle := v_target;
  else
    select oc.* into v_cycle from public.order_cycles oc
    where oc.active=true and oc.cutoff_at >= now()
    order by oc.cutoff_at asc limit 1;
  end if;

  select coalesce(sum(oi.quantity),0)::bigint, coalesce(sum(oi.sample_quantity),0)::bigint
  into v_total_perfumes,v_total_samples
  from public.order_items oi where oi.order_id=v_order.id;

  return query select
    v_order.id,
    v_order.status,
    case when v_order.status='confirmed' then 'Pedido cerrado'
         when v_order.status='reopened' then 'Pedido reabierto'
         else 'Pedido abierto' end,
    (v_order.status in ('draft','reopened')),
    v_order.folio,
    v_order.cycle_id,
    v_cycle.name,
    v_cycle.cutoff_at,
    v_cycle.order_day,
    v_order.reopened_at,
    v_total_perfumes,
    v_total_samples,
    coalesce(v_cycle.cycle_type,'regular'),
    v_cycle.reason;
end;
$$;
revoke all on function public.get_portal_current_order() from public;
grant execute on function public.get_portal_current_order() to authenticated;

-- 5) Confirmación: si el borrador ya pertenece a un corte abierto, confirma en
-- ese corte. Si ya cerró, cae al siguiente abierto. Reaperturas conservan la
-- lógica validada de S14.
create or replace function public.confirm_order(p_order_id uuid)
returns table (order_id uuid, folio text, cycle_id uuid, confirmed_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_status public.order_status;
  v_existing_cycle uuid;
  v_existing_folio text;
  v_cycle_id uuid;
  v_order_day date;
  v_folio text;
  v_confirmed_at timestamptz := now();
  v_moved_cycle boolean := false;
begin
  if auth.uid() is null then raise exception 'Usuario no autenticado'; end if;

  select o.user_id,o.status,o.cycle_id,o.folio
  into v_user_id,v_status,v_existing_cycle,v_existing_folio
  from public.orders o where o.id=p_order_id for update;

  if v_user_id is null then raise exception 'Pedido no encontrado'; end if;
  if v_user_id <> auth.uid() then raise exception 'No tienes permiso para confirmar este pedido'; end if;
  if v_status not in ('draft','reopened') then raise exception 'Este pedido ya fue confirmado'; end if;
  if not exists(select 1 from public.order_items oi where oi.order_id=p_order_id) then
    raise exception 'No puedes confirmar un pedido vacío';
  end if;

  -- Si el pedido ya estaba ligado a un corte que sigue abierto, se respeta.
  if v_existing_cycle is not null then
    select oc.id,oc.order_day into v_cycle_id,v_order_day
    from public.order_cycles oc
    where oc.id=v_existing_cycle and oc.active=true and oc.cutoff_at >= v_confirmed_at;
  end if;

  -- Si cerró o no tenía corte, usa el próximo disponible.
  if v_cycle_id is null then
    select oc.id,oc.order_day into v_cycle_id,v_order_day
    from public.order_cycles oc
    where oc.active=true and oc.cutoff_at >= v_confirmed_at
    order by oc.cutoff_at asc limit 1;
    v_moved_cycle := v_existing_cycle is not null and v_cycle_id is distinct from v_existing_cycle;
  end if;

  if v_cycle_id is null then raise exception 'No hay un próximo corte de pedido configurado'; end if;

  if exists(
    select 1 from public.orders o
    where o.user_id=v_user_id and o.cycle_id=v_cycle_id and o.id<>p_order_id
      and o.status<>'cancelled'
  ) then
    raise exception 'Ya tienes un pedido registrado para este corte';
  end if;

  v_folio := coalesce(v_existing_folio,
    'PRV-'||to_char(v_order_day,'YYYYMMDD')||'-'||lpad(nextval('public.order_folio_seq')::text,6,'0'));

  if v_moved_cycle and to_regclass('public.delivery_items') is not null then
    delete from public.delivery_items di
    where di.order_item_id in (select oi.id from public.order_items oi where oi.order_id=p_order_id);
  end if;

  update public.orders
  set cycle_id=v_cycle_id,status='confirmed',folio=v_folio,
      confirmed_at=v_confirmed_at,updated_at=v_confirmed_at
  where id=p_order_id;

  insert into public.order_events(order_id,actor_user_id,event_type,note)
  values(p_order_id,auth.uid(),'confirmed',
    case when v_moved_cycle then 'Pedido reconfirmado y reasignado automáticamente al siguiente corte' else null end);

  return query select p_order_id,v_folio,v_cycle_id,v_confirmed_at;
end;
$$;
revoke all on function public.confirm_order(uuid) from public;
grant execute on function public.confirm_order(uuid) to authenticated;

-- Validación informativa.
select
  (select count(*) from public.order_cycles where cycle_type='extraordinary') as extraordinary_cycles,
  to_regprocedure('public.admin_create_extraordinary_cycle(date,timestamp with time zone,text)') is not null as create_rpc_ready,
  to_regprocedure('public.get_portal_current_order()') is not null as portal_rpc_ready,
  to_regprocedure('public.get_admin_cycles_dashboard()') is not null as dashboard_rpc_ready;
