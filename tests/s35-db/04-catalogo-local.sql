-- Solo pruebas locales: piezas del catálogo real que la base mínima no trae (columnas y tipos que usan S10, S11 y S24).
begin;
do $$ begin
  if to_regtype('public.perfume_profile_status') is null then create type public.perfume_profile_status as enum ('basic','enriched'); end if;
end $$;
alter table public.perfumes add column if not exists image_storage_path text;
alter table public.perfumes alter column profile_status drop default,
  alter column profile_status type public.perfume_profile_status using coalesce(profile_status::text,'enriched')::public.perfume_profile_status,
  alter column profile_status set default 'enriched', alter column profile_status set not null;
create unique index if not exists perfume_keys_code_local on public.perfume_keys(code);
commit;
