create extension if not exists pgcrypto;

create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state text,
  slug text not null unique,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'cities_name_key'
      and conrelid = 'public.cities'::regclass
  ) then
    alter table public.cities
      add constraint cities_name_key unique (name);
  end if;
end $$;

create unique index if not exists cities_lower_name_unique
  on public.cities (lower(name));

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  city_id uuid references public.cities(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.providers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  city_id uuid references public.cities(id) on delete restrict,
  skills text[] not null default '{}',
  lat double precision,
  lng double precision,
  rating numeric(2,1) not null default 0,
  avg_response_mins integer,
  repeat_customer_pct integer,
  trust_score integer,
  available boolean not null default true,
  subscription_status text not null default 'inactive',
  created_at timestamptz not null default now(),
  constraint providers_rating_check check (rating >= 0 and rating <= 5),
  constraint providers_subscription_check check (
    subscription_status in ('active', 'inactive', 'expired')
  )
);

alter table public.providers
  add column if not exists city_id uuid references public.cities(id) on delete restrict;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'providers_name_key'
      and conrelid = 'public.providers'::regclass
  ) then
    alter table public.providers
      add constraint providers_name_key unique (name);
  end if;
end $$;

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete set null,
  city_id uuid references public.cities(id) on delete restrict,
  description text not null,
  image_url text,
  status text not null default 'pending',
  provider_id uuid references public.providers(id) on delete set null,
  price_min integer,
  price_max integer,
  final_amount integer,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint jobs_status_check check (
    status in ('pending', 'diagnosed', 'matched', 'requested', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled')
  )
);

create table if not exists public.job_issues (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  problem text not null,
  skill text,
  urgency text,
  diy_possible boolean not null default false,
  diy_steps jsonb not null default '[]'::jsonb,
  price_min integer,
  price_max integer,
  labour integer,
  materials integer
);

create table if not exists public.followups (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  due_at timestamptz not null,
  response text,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.maintenance_reminders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  service text not null,
  next_due timestamptz not null,
  provider_id uuid references public.providers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists providers_city_id_idx on public.providers(city_id);
create index if not exists providers_available_idx on public.providers(available);
create index if not exists jobs_customer_id_idx on public.jobs(customer_id);
create index if not exists jobs_provider_id_idx on public.jobs(provider_id);
create index if not exists jobs_status_idx on public.jobs(status);

alter table public.cities enable row level security;
alter table public.categories enable row level security;
alter table public.customers enable row level security;
alter table public.providers enable row level security;
alter table public.jobs enable row level security;
alter table public.job_issues enable row level security;
alter table public.followups enable row level security;
alter table public.maintenance_reminders enable row level security;
