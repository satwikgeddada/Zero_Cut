create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('customer', 'provider')),
  full_name text not null default '',
  phone text,
  city_id uuid references public.cities(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.providers
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists service_radius_km integer,
  add column if not exists price_per_visit integer;

create unique index if not exists providers_user_id_unique
  on public.providers(user_id)
  where user_id is not null;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  plan text not null default 'monthly',
  status text not null check (status in ('trialing', 'active', 'past_due', 'cancelled')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  amount integer not null default 2000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists subscriptions_provider_id_unique
  on public.subscriptions(provider_id);

alter table public.jobs
  add column if not exists customer_user_id uuid references auth.users(id) on delete set null;

insert into public.subscriptions (
  provider_id,
  plan,
  status,
  trial_ends_at,
  current_period_end,
  amount
)
select
  providers.id,
  'monthly',
  'trialing',
  now() + interval '30 days',
  null,
  2000
from public.providers as providers
where providers.user_id is null
on conflict (provider_id) do nothing;

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'role', 'customer'),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do update
  set
    role = excluded.role,
    full_name = excluded.full_name,
    phone = excluded.phone;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

alter table public.profiles enable row level security;
alter table public.providers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.jobs enable row level security;
alter table public.job_issues enable row level security;

drop policy if exists profiles_own_select on public.profiles;
create policy profiles_own_select
  on public.profiles
  for select
  using (auth.uid() = id);

drop policy if exists profiles_own_update on public.profiles;
create policy profiles_own_update
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists providers_owner_select on public.providers;
create policy providers_owner_select
  on public.providers
  for select
  using (user_id = auth.uid());

drop policy if exists providers_owner_update on public.providers;
create policy providers_owner_update
  on public.providers
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists providers_owner_insert on public.providers;
create policy providers_owner_insert
  on public.providers
  for insert
  with check (user_id = auth.uid());

drop policy if exists subscriptions_owner_select on public.subscriptions;
create policy subscriptions_owner_select
  on public.subscriptions
  for select
  using (
    exists (
      select 1
      from public.providers
      where providers.id = subscriptions.provider_id
        and providers.user_id = auth.uid()
    )
  );

drop policy if exists subscriptions_owner_update on public.subscriptions;
create policy subscriptions_owner_update
  on public.subscriptions
  for update
  using (
    exists (
      select 1
      from public.providers
      where providers.id = subscriptions.provider_id
        and providers.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.providers
      where providers.id = subscriptions.provider_id
        and providers.user_id = auth.uid()
    )
  );

drop policy if exists jobs_customer_select on public.jobs;
create policy jobs_customer_select
  on public.jobs
  for select
  using (
    customer_user_id = auth.uid()
    or exists (
      select 1
      from public.customers
      where customers.id = jobs.customer_id
        and customers.id::text = auth.uid()::text
    )
  );

drop policy if exists jobs_customer_insert on public.jobs;
create policy jobs_customer_insert
  on public.jobs
  for insert
  with check (
    customer_user_id = auth.uid()
  );

drop policy if exists jobs_provider_select on public.jobs;
create policy jobs_provider_select
  on public.jobs
  for select
  using (
    exists (
      select 1
      from public.providers
      where providers.user_id = auth.uid()
        and (
          providers.id = jobs.provider_id
          or (
            jobs.status in ('diagnosed', 'matched', 'pending')
            and exists (
              select 1
              from public.job_issues
              where job_issues.job_id = jobs.id
                and providers.skills @> array[job_issues.skill]
            )
          )
        )
    )
  );

drop policy if exists jobs_provider_update on public.jobs;
create policy jobs_provider_update
  on public.jobs
  for update
  using (
    exists (
      select 1
      from public.providers
      where providers.user_id = auth.uid()
        and providers.id = jobs.provider_id
    )
  )
  with check (
    exists (
      select 1
      from public.providers
      where providers.user_id = auth.uid()
        and providers.id = jobs.provider_id
    )
  );
