-- Staged only. Public fields are sourced exclusively from the existing public RPC.
begin;
create or replace function public.get_public_catalog_versioned(p_versions jsonb default '{}'::jsonb)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with source as (
    select c.id,c.name,c.designer,c.category,c.image_url,c.availability_status,c.profile_status,
      case when jsonb_typeof(c.profile_data)='object' then c.profile_data else '{}'::jsonb end as profile_data
    from public.get_public_catalog() c
  ), versioned as (
    select s.*, md5(s.profile_data::text) as profile_version from source s
  )
  select coalesce(jsonb_agg(
    (to_jsonb(v)-'profile_data') ||
    case when coalesce(p_versions->>v.id::text,'')=v.profile_version then '{}'::jsonb
         else jsonb_build_object('profile_data',v.profile_data) end
    order by v.designer,v.name,v.id), '[]'::jsonb)
  from versioned v;
$$;
revoke all on function public.get_public_catalog_versioned(jsonb) from public;
grant execute on function public.get_public_catalog_versioned(jsonb) to anon,authenticated;
commit;
