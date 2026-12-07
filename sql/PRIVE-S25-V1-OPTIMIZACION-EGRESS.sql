-- PRIVÉ S25 V1 · Optimización de egress / ancho de banda
-- Seguro para ejecutar más de una vez.

create or replace function public.get_public_catalog_lean()
returns table(
  id uuid,
  name text,
  designer text,
  category text,
  image_url text,
  availability_status text,
  profile_status text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    p.id,
    p.name,
    p.designer,
    p.category::text,
    p.image_url,
    p.availability_status::text,
    p.profile_status::text
  from public.perfumes p
  where p.active = true
  order by p.designer asc, p.name asc;
$$;

revoke all on function public.get_public_catalog_lean() from public;
grant execute on function public.get_public_catalog_lean() to anon, authenticated;

comment on function public.get_public_catalog_lean() is
'Catálogo público ligero S25. Los perfiles olfativos se sirven como archivo estático sanitizado desde GitHub Pages para reducir egress de Supabase.';

-- Los objetos existentes fueron subidos históricamente con no-cache.
-- S25 conserva la misma imagen pero permite al navegador reutilizarla por 1 año.
-- Las futuras sustituciones usan ?v=<timestamp>, así que una imagen nueva obtiene URL nueva.
update storage.objects
set metadata = jsonb_set(
      coalesce(metadata, '{}'::jsonb),
      '{cacheControl}',
      to_jsonb('max-age=31536000'::text),
      true
    ),
    updated_at = now()
where bucket_id = 'perfume-images'
  and coalesce(metadata->>'cacheControl','') <> 'max-age=31536000';

select
  to_regprocedure('public.get_public_catalog_lean()') is not null as lean_rpc_ready,
  count(*)::int as storage_objects,
  count(*) filter (where metadata->>'cacheControl'='max-age=31536000')::int as long_cache_objects
from storage.objects
where bucket_id='perfume-images';
