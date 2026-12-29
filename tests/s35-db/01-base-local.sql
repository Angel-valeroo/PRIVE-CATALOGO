-- Base mínima LOCAL para probar S35. Reproduce columnas, permisos y RLS del esquema
-- público de PRIVE-SISTEMA consultado (solo lectura) el 2026-12-29. Sin datos reales.
-- NUNCA ejecutar en Supabase: crea roles y el esquema auth de prueba.
do $$ begin
 if to_regnamespace('auth') is not null then raise exception 'Esta base ya tiene auth: usa una base local vacía'; end if;
end $$;
do $$ declare r text; begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if not exists(select 1 from pg_roles where rolname=r) then execute format('create role %I nologin',r); end if;
 end loop;
end $$;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth, public to anon,authenticated,service_role;
grant execute on function auth.uid() to anon,authenticated,service_role;
alter default privileges in schema public grant truncate,references,trigger on tables to anon,authenticated,service_role;
create type public.account_status as enum('active','inactive','pending');
create type public.order_status as enum('draft','confirmed','reopened','cancelled');
create type public.perfume_availability_status as enum('available','out_of_stock');
create type public.unisex_presentation as enum('caballero','dama');
create type public.user_role as enum('admin','distributor','reseller');
create table public.profiles(
 id uuid primary key references auth.users(id) on delete cascade, full_name text not null, alias text,
 role public.user_role not null default 'reseller', status public.account_status not null default 'pending',
 parent_distributor_id uuid references public.profiles(id) on delete set null, phone text, instagram_url text, city text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.perfumes(
 id uuid primary key default gen_random_uuid(), name text not null, designer text, category text, image_url text,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 availability_status public.perfume_availability_status not null default 'available',
 profile_status text); -- el portal la lee; tipo supuesto, S35 no la usa
create table public.perfume_keys(
 perfume_id uuid primary key references public.perfumes(id) on delete cascade, code text not null unique,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.order_cycles(
 id uuid primary key default gen_random_uuid(), name text not null, order_day date not null, cutoff_at timestamptz not null,
 active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 cycle_type text not null default 'regular' check(cycle_type in ('regular','extraordinary')), reason text,
 created_by uuid references public.profiles(id) on delete set null);
create table public.orders(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete restrict,
 cycle_id uuid references public.order_cycles(id) on delete restrict, status public.order_status not null default 'draft',
 folio text unique, confirmed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 reopened_at timestamptz, reopened_by uuid references public.profiles(id) on delete set null, reopen_count integer not null default 0,
 reopen_reason text, cancelled_at timestamptz, cancelled_by uuid references public.profiles(id) on delete set null, cancel_reason text);
create unique index orders_one_editable_per_user_idx on public.orders(user_id) where status in ('draft','reopened');
create unique index orders_one_live_per_user_cycle_idx on public.orders(user_id,cycle_id) where cycle_id is not null and status<>'cancelled';
create table public.order_items(
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 perfume_id uuid not null references public.perfumes(id) on delete restrict, quantity integer not null default 1 check(quantity>0),
 customer_note text, sample_quantity integer not null default 0 check(sample_quantity>=0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), presentation public.unisex_presentation);
create sequence public.order_folio_seq;
create function public.current_user_role() returns public.user_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id = auth.uid() limit 1; $$;
grant select on public.profiles,public.perfumes,public.order_cycles,public.orders,public.order_items to authenticated;
grant insert on public.orders,public.order_items to authenticated;
grant update,delete on public.order_items to authenticated;
alter table public.profiles enable row level security; alter table public.perfumes enable row level security;
alter table public.perfume_keys enable row level security; alter table public.order_cycles enable row level security;
alter table public.orders enable row level security; alter table public.order_items enable row level security;
revoke all on public.perfume_keys from anon,authenticated;
create policy profiles_select_own on public.profiles for select to authenticated using (id=auth.uid() or public.current_user_role()='admin');
create policy perfumes_select_authenticated on public.perfumes for select to authenticated using (active or public.current_user_role()='admin');
create policy order_cycles_select_authenticated on public.order_cycles for select to authenticated using (active or public.current_user_role()='admin');
create policy orders_select_own on public.orders for select to authenticated using (user_id=auth.uid() or public.current_user_role()='admin');
create policy order_items_select_own on public.order_items for select to authenticated using (exists(select 1 from public.orders where orders.id=order_items.order_id and (orders.user_id=auth.uid() or public.current_user_role()='admin')));
create policy order_items_update_own_editable on public.order_items for update to authenticated using (exists(select 1 from public.orders o where o.id=order_items.order_id and o.user_id=auth.uid() and o.status in ('draft','reopened')))
 with check (exists(select 1 from public.orders o where o.id=order_items.order_id and o.user_id=auth.uid() and o.status in ('draft','reopened')));
create policy order_items_insert_own_editable on public.order_items for insert to authenticated with check (exists(select 1 from public.orders o where o.id=order_items.order_id and o.user_id=auth.uid() and o.status in ('draft','reopened')));
create policy orders_insert_own_draft on public.orders for insert to authenticated with check ((user_id=auth.uid() and status='draft' and folio is null and confirmed_at is null) or public.current_user_role()='admin');
create policy order_items_delete_own_editable on public.order_items for delete to authenticated using (exists(select 1 from public.orders o where o.id=order_items.order_id and o.user_id=auth.uid() and o.status in ('draft','reopened')));
-- Trigger vigente en producción (comparado el 2026-12-29); no estaba en el repositorio.
create function public.validate_order_item_presentation() returns trigger language plpgsql set search_path=public as $$
declare v_category text;
begin
 select p.category into v_category from public.perfumes p where p.id=new.perfume_id;
 if v_category is null then raise exception 'Perfume no encontrado'; end if;
 if lower(v_category)='unisex' then
  if new.presentation is null then raise exception 'Los perfumes Unisex requieren presentación Caballero o Dama'; end if;
 elsif new.presentation is not null then raise exception 'La presentación solo aplica a perfumes Unisex'; end if;
 return new;
end $$;
create trigger trg_validate_order_item_presentation before insert or update of perfume_id,presentation on public.order_items
 for each row execute function public.validate_order_item_presentation();
