alter table public.cities
  add column if not exists lat double precision,
  add column if not exists lng double precision;
