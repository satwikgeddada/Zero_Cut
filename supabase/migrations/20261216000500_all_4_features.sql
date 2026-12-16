-- Consolidated idempotent migration for Features 1-4 (Price Guide, Trust Score, Maintenance Reminders, Follow-up Agent)

-- 1. Providers columns (radius, price, flag status, trial support)
alter table public.providers
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists service_radius_km integer,
  add column if not exists price_per_visit integer,
  add column if not exists flagged boolean not null default false,
  add column if not exists flag_reason text;

create unique index if not exists providers_user_id_unique
  on public.providers(user_id)
  where user_id is not null;

alter table public.providers drop constraint if exists providers_subscription_check;
alter table public.providers
  add constraint providers_subscription_check check (
    subscription_status in ('active', 'inactive', 'expired', 'trialing')
  );

-- 2. Jobs & job_issues compatibility
alter table public.jobs
  add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
  add column if not exists image_url text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists short_id text,
  add column if not exists booked_slot text,
  add column if not exists booked_address text,
  add column if not exists booked_notes text,
  add column if not exists declined_providers uuid[] not null default '{}';

alter table public.jobs
  alter column customer_id drop not null,
  alter column customer_user_id drop not null,
  alter column city_id drop not null,
  alter column provider_id drop not null,
  alter column image_url drop not null,
  alter column price_min drop not null,
  alter column price_max drop not null,
  alter column final_amount drop not null,
  alter column completed_at drop not null;

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs
  add constraint jobs_status_check check (
    status in (
      'pending', 'draft', 'diagnosed', 'matched', 'requested',
      'accepted', 'on_the_way', 'in_progress', 'completed', 'closed',
      'cancelled', 'declined'
    )
  );

-- 3. Feature 1: service_catalog (Price Guide)
create table if not exists public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  problem_name text not null unique,
  typical_min integer not null check (typical_min >= 0),
  typical_max integer not null check (typical_max >= typical_min),
  avg_duration_mins integer not null check (avg_duration_mins > 0),
  diy_possible boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists service_catalog_category_idx
  on public.service_catalog(category_id);

alter table public.service_catalog enable row level security;

drop policy if exists service_catalog_public_select on public.service_catalog;
create policy service_catalog_public_select
  on public.service_catalog for select using (true);

insert into public.categories (name, slug)
values
  ('Plumbing', 'plumbing'),
  ('Electrical', 'electrical'),
  ('AC Repair', 'ac-repair'),
  ('Cleaning', 'cleaning'),
  ('Carpentry', 'carpentry'),
  ('Pest Control', 'pest-control'),
  ('Painting', 'painting'),
  ('Appliance Repair', 'appliance-repair'),
  ('Cooking', 'cooking'),
  ('Gardening', 'gardening')
on conflict (slug) do nothing;

insert into public.service_catalog (
  category_id,
  problem_name,
  typical_min,
  typical_max,
  avg_duration_mins,
  diy_possible
)
select
  c.id,
  v.problem_name,
  v.typical_min,
  v.typical_max,
  v.avg_duration_mins,
  v.diy_possible
from (
  values
    ('plumbing', 'Leaking tap', 250, 600, 30, true),
    ('plumbing', 'Clogged drain', 350, 900, 45, true),
    ('plumbing', 'Toilet flush tank repair', 400, 900, 45, false),
    ('plumbing', 'Burst or leaking pipe joint', 500, 1300, 60, false),
    ('plumbing', 'Washbasin or sink installation', 700, 1600, 90, false),
    ('plumbing', 'Overhead water tank cleaning', 800, 1800, 90, false),
    ('electrical', 'Tripped MCB', 300, 750, 30, true),
    ('electrical', 'Fan not working', 350, 850, 45, false),
    ('electrical', 'Switchboard repair', 400, 950, 45, false),
    ('electrical', 'Ceiling fan installation', 450, 900, 45, false),
    ('electrical', 'Inverter or UPS wiring check', 500, 1200, 60, false),
    ('electrical', 'Short circuit fault tracing', 600, 1500, 75, false),
    ('ac-repair', 'AC not cooling', 600, 1800, 60, false),
    ('ac-repair', 'AC gas refill', 1800, 3500, 90, false),
    ('ac-repair', 'AC foam jet service', 500, 1000, 60, false),
    ('ac-repair', 'AC water leakage fix', 450, 1100, 45, false),
    ('ac-repair', 'Split AC installation', 1400, 2500, 120, false),
    ('cleaning', 'Bathroom deep cleaning', 500, 1200, 60, true),
    ('cleaning', 'Kitchen deep cleaning', 900, 2200, 120, false),
    ('cleaning', 'Sofa shampooing per 3-seater', 600, 1400, 60, false),
    ('cleaning', 'Full 2BHK home deep cleaning', 2500, 5000, 240, false),
    ('cleaning', 'Balcony and window glass cleaning', 450, 1000, 60, true),
    ('carpentry', 'Door hinge or latch repair', 350, 800, 45, true),
    ('carpentry', 'Cupboard handle or channel fix', 450, 1000, 60, false),
    ('carpentry', 'Bed frame creak or leg repair', 600, 1400, 75, false),
    ('carpentry', 'Curtain rod and blind mounting', 350, 750, 45, true),
    ('carpentry', 'Modular kitchen drawer alignment', 500, 1200, 60, false),
    ('pest-control', 'Pest control per room', 700, 1500, 60, false),
    ('pest-control', 'Cockroach gel treatment', 600, 1200, 45, false),
    ('pest-control', 'Termite anti-drill treatment', 2200, 5500, 150, false),
    ('pest-control', 'Bed bug spray treatment', 1200, 2800, 90, false),
    ('pest-control', 'Mosquito fogging and control', 600, 1300, 45, false),
    ('painting', 'Wall painting per room', 3500, 7500, 360, false),
    ('painting', 'Damp wall waterproofing coat', 1500, 3500, 150, false),
    ('painting', 'Ceiling touch-up and putty repair', 900, 2000, 120, false),
    ('painting', 'Door and grill enamel painting', 700, 1600, 90, true),
    ('appliance-repair', 'Washing machine not draining', 550, 1400, 60, false),
    ('appliance-repair', 'Refrigerator not cooling', 600, 1800, 60, false),
    ('appliance-repair', 'RO water purifier filter change', 700, 1800, 45, false),
    ('appliance-repair', 'Geyser not heating water', 500, 1300, 45, false),
    ('appliance-repair', 'Microwave oven not heating', 550, 1500, 60, false),
    ('cooking', 'Cook per day', 500, 1000, 120, false),
    ('cooking', 'Party or family lunch chef', 1500, 3500, 240, false),
    ('cooking', 'Monthly home cook trial visit', 400, 800, 60, false),
    ('gardening', 'Balcony plant repotting and pruning', 450, 1000, 60, true),
    ('gardening', 'Lawn mowing and garden cleanup', 700, 1600, 90, false)
) as v(category_slug, problem_name, typical_min, typical_max, avg_duration_mins, diy_possible)
join public.categories c on c.slug = v.category_slug
on conflict (problem_name) do nothing;

-- 4. Feature 2: provider_ratings table
create table if not exists public.provider_ratings (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  customer_name text not null default 'Homeowner',
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now()
);

create index if not exists provider_ratings_provider_id_idx
  on public.provider_ratings(provider_id);

alter table public.provider_ratings enable row level security;

drop policy if exists provider_ratings_public_select on public.provider_ratings;
create policy provider_ratings_public_select
  on public.provider_ratings for select using (true);

drop policy if exists provider_ratings_public_insert on public.provider_ratings;
create policy provider_ratings_public_insert
  on public.provider_ratings for insert with check (true);

-- 5. Feature 3: maintenance_reminders status + customer_user_id + notifications table
alter table public.maintenance_reminders
  add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
  add column if not exists status text not null default 'scheduled';

alter table public.maintenance_reminders drop constraint if exists maintenance_reminders_status_check;
alter table public.maintenance_reminders
  add constraint maintenance_reminders_status_check check (
    status in ('scheduled', 'reminded', 'booked', 'completed')
  );

alter table public.maintenance_reminders enable row level security;
drop policy if exists maintenance_reminders_public_select on public.maintenance_reminders;
create policy maintenance_reminders_public_select
  on public.maintenance_reminders for select using (true);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  provider_id uuid references public.providers(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_customer_id_idx on public.notifications(customer_id);
create index if not exists notifications_provider_id_idx on public.notifications(provider_id);

alter table public.notifications enable row level security;

drop policy if exists notifications_public_select on public.notifications;
create policy notifications_public_select
  on public.notifications for select using (true);

drop policy if exists notifications_public_insert on public.notifications;
create policy notifications_public_insert
  on public.notifications for insert with check (true);

drop policy if exists notifications_public_update on public.notifications;
create policy notifications_public_update
  on public.notifications for update using (true) with check (true);

-- 6. Feature 4: followups comment + agent_events table
alter table public.followups
  add column if not exists comment text;

alter table public.followups enable row level security;
drop policy if exists followups_public_select on public.followups;
create policy followups_public_select
  on public.followups for select using (true);

create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  agent text not null check (agent in ('diagnosis', 'pricing', 'matching', 'scheduling', 'followup')),
  message text not null,
  status text not null default 'done' check (status in ('running', 'done', 'error')),
  created_at timestamptz not null default now()
);

create index if not exists agent_events_job_id_idx on public.agent_events(job_id);
create index if not exists agent_events_created_at_idx on public.agent_events(created_at);

alter table public.agent_events enable row level security;
drop policy if exists agent_events_public_select on public.agent_events;
create policy agent_events_public_select
  on public.agent_events for select using (true);
drop policy if exists agent_events_service_insert on public.agent_events;
create policy agent_events_service_insert
  on public.agent_events for insert with check (true);
drop policy if exists agent_events_service_delete on public.agent_events;
create policy agent_events_service_delete
  on public.agent_events for delete using (true);

-- 7. Short job numbers (ZC-1000+) & job_requests table
create sequence if not exists public.job_short_id_seq start 1000 increment 1;

create or replace function public.assign_job_short_id()
returns trigger language plpgsql as $$
begin
  if new.short_id is null then
    new.short_id := 'ZC-' || nextval('public.job_short_id_seq')::text;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_assign_short_id on public.jobs;
create trigger jobs_assign_short_id
  before insert on public.jobs
  for each row execute function public.assign_job_short_id();

create unique index if not exists jobs_short_id_unique on public.jobs(short_id);

create table if not exists public.job_requests (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  offered_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (job_id, provider_id)
);

create index if not exists job_requests_job_id_idx on public.job_requests(job_id);
create index if not exists job_requests_provider_id_idx on public.job_requests(provider_id);
create index if not exists job_requests_status_idx on public.job_requests(status);

alter table public.job_requests enable row level security;

drop policy if exists job_requests_public_select on public.job_requests;
create policy job_requests_public_select
  on public.job_requests for select using (true);
drop policy if exists job_requests_service_insert on public.job_requests;
create policy job_requests_service_insert
  on public.job_requests for insert with check (true);
drop policy if exists job_requests_service_update on public.job_requests;
create policy job_requests_service_update
  on public.job_requests for update using (true) with check (true);
