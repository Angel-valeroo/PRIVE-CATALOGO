-- S35.16: public read-only stock view for immediate delivery.
-- Exposes only central available inventory; no keys, costs, reservations, or controls.

create or replace view public.s35_public_available_stock as
select
  i.perfume_id,
  p.name,
  p.designer,
  p.category,
  p.image_url,
  greatest(i.on_hand - i.reserved, 0)::integer as available
from public.s35_inventory as i
join public.perfumes as p on p.id = i.perfume_id
where i.fayuca_id is null
  and p.active = true
  and greatest(i.on_hand - i.reserved, 0) > 0;

revoke all on table public.s35_public_available_stock from public, anon, authenticated;
grant select on table public.s35_public_available_stock to anon, authenticated;

