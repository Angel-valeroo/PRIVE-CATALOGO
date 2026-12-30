-- S35.16 follow-up: use a curated read-only RPC instead of a security-definer view.
drop view if exists public.s35_public_available_stock;

create or replace function public.get_public_available_stock()
returns table(
  perfume_id uuid,
  name text,
  designer text,
  category text,
  image_url text,
  available integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.perfume_id,
    p.name,
    p.designer,
    p.category,
    p.image_url,
    greatest(i.on_hand - i.reserved, 0)::integer
  from public.s35_inventory as i
  join public.perfumes as p on p.id = i.perfume_id
  where i.fayuca_id is null
    and p.active = true
    and greatest(i.on_hand - i.reserved, 0) > 0
  order by p.name;
$$;

revoke all on function public.get_public_available_stock() from public, anon, authenticated;
grant execute on function public.get_public_available_stock() to anon, authenticated;

