alter table public.cities
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table public.providers
  add column if not exists phone text;

create unique index if not exists cities_lower_name_unique
  on public.cities (lower(name));

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'cities_name_key'
      and conrelid = 'public.cities'::regclass
  ) then
    alter table public.cities
      add constraint cities_name_key unique (name);
  end if;
end $$;
