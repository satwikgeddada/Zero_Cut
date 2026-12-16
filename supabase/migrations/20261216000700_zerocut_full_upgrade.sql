-- ZeroCut Full Upgrade Migration (Idempotent)
-- Covers Parts 1-4: Provider Profile/Skills, Jobs State Machine, Nearby Fields, Reviews/Trust, Reminders, Notifications, 62+ Price Guide Items, and Demo Seed Data

-- =====================================================================
-- 1. CATEGORIES & CITIES
-- =====================================================================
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

alter table public.cities
  add column if not exists lat double precision,
  add column if not exists lng double precision;

insert into public.cities (name, state, slug, lat, lng)
select v.name, v.state, v.slug, v.lat, v.lng
from (
  values
    ('Amalapuram', 'Andhra Pradesh', 'amalapuram', 16.5787, 82.0064),
    ('Kakinada', 'Andhra Pradesh', 'kakinada', 16.9891, 82.2475),
    ('Rajahmundry', 'Andhra Pradesh', 'rajahmundry', 17.0005, 81.8040),
    ('Hyderabad', 'Telangana', 'hyderabad', 17.3850, 78.4867),
    ('Mumbai', 'Maharashtra', 'mumbai', 19.0760, 72.8777),
    ('Bengaluru', 'Karnataka', 'bengaluru', 12.9716, 77.5946)
) as v(name, state, slug, lat, lng)
where not exists (
  select 1 from public.cities c where lower(c.name) = lower(v.name) or c.slug = v.slug
);

update public.cities set lat = 16.5787, lng = 82.0064 where lower(name) = 'amalapuram' and (lat is null or lng is null);
update public.cities set lat = 16.9891, lng = 82.2475 where lower(name) = 'kakinada' and (lat is null or lng is null);
update public.cities set lat = 17.0005, lng = 81.8040 where lower(name) = 'rajahmundry' and (lat is null or lng is null);
update public.cities set lat = 17.3850, lng = 78.4867 where lower(name) = 'hyderabad' and (lat is null or lng is null);
update public.cities set lat = 19.0760, lng = 72.8777 where lower(name) = 'mumbai' and (lat is null or lng is null);
update public.cities set lat = 12.9716, lng = 77.5946 where lower(name) = 'bengaluru' and (lat is null or lng is null);

-- =====================================================================
-- 2. PROVIDERS & PROVIDER SKILLS
-- =====================================================================
alter table public.providers
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists bio text,
  add column if not exists experience_years integer not null default 1,
  add column if not exists photo_url text,
  add column if not exists service_radius_km integer not null default 15,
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

create table if not exists public.provider_skills (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  price_per_visit integer,
  created_at timestamptz not null default now(),
  unique (provider_id, category_id)
);

create index if not exists provider_skills_provider_idx on public.provider_skills(provider_id);
create index if not exists provider_skills_category_idx on public.provider_skills(category_id);

alter table public.provider_skills enable row level security;
drop policy if exists provider_skills_public_select on public.provider_skills;
create policy provider_skills_public_select on public.provider_skills for select using (true);
drop policy if exists provider_skills_public_insert on public.provider_skills;
create policy provider_skills_public_insert on public.provider_skills for insert with check (true);
drop policy if exists provider_skills_public_update on public.provider_skills;
create policy provider_skills_public_update on public.provider_skills for update using (true) with check (true);
drop policy if exists provider_skills_public_delete on public.provider_skills;
create policy provider_skills_public_delete on public.provider_skills for delete using (true);

-- =====================================================================
-- 3. SUBSCRIPTIONS, RATINGS, JOBS, REQUESTS, EVENTS, REMINDERS, NOTIFICATIONS
-- =====================================================================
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
create unique index if not exists subscriptions_provider_id_unique on public.subscriptions(provider_id);

create table if not exists public.provider_ratings (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.providers(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  customer_name text not null default 'Homeowner',
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now()
);
create index if not exists provider_ratings_provider_id_idx on public.provider_ratings(provider_id);
alter table public.provider_ratings enable row level security;
drop policy if exists provider_ratings_public_select on public.provider_ratings;
create policy provider_ratings_public_select on public.provider_ratings for select using (true);
drop policy if exists provider_ratings_public_insert on public.provider_ratings;
create policy provider_ratings_public_insert on public.provider_ratings for insert with check (true);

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
  alter column completed_at drop not null,
  alter column status set default 'diagnosed';

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs
  add constraint jobs_status_check check (
    status in (
      'pending', 'draft', 'diagnosed', 'matched', 'requested',
      'accepted', 'on_the_way', 'in_progress', 'completed', 'closed',
      'cancelled', 'declined'
    )
  );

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

do $$
declare
  r record;
begin
  for r in select id from public.jobs where short_id is null order by created_at loop
    update public.jobs
    set short_id = 'ZC-' || nextval('public.job_short_id_seq')::text
    where id = r.id;
  end loop;
end $$;
create unique index if not exists jobs_short_id_unique on public.jobs(short_id);

create table if not exists public.job_requests (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  provider_id uuid not null references public.providers(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  decline_reason text,
  offered_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (job_id, provider_id)
);
alter table public.job_requests add column if not exists decline_reason text;
create index if not exists job_requests_job_id_idx on public.job_requests(job_id);
create index if not exists job_requests_provider_id_idx on public.job_requests(provider_id);
alter table public.job_requests enable row level security;
drop policy if exists job_requests_public_select on public.job_requests;
create policy job_requests_public_select on public.job_requests for select using (true);
drop policy if exists job_requests_service_insert on public.job_requests;
create policy job_requests_service_insert on public.job_requests for insert with check (true);
drop policy if exists job_requests_service_update on public.job_requests;
create policy job_requests_service_update on public.job_requests for update using (true) with check (true);

create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  agent text not null check (agent in ('diagnosis', 'pricing', 'matching', 'scheduling', 'followup')),
  message text not null,
  status text not null default 'done' check (status in ('running', 'done', 'error')),
  created_at timestamptz not null default now()
);
create index if not exists agent_events_job_id_idx on public.agent_events(job_id);
alter table public.agent_events enable row level security;
drop policy if exists agent_events_public_select on public.agent_events;
create policy agent_events_public_select on public.agent_events for select using (true);
drop policy if exists agent_events_service_insert on public.agent_events;
create policy agent_events_service_insert on public.agent_events for insert with check (true);

alter table public.followups add column if not exists comment text;
alter table public.followups enable row level security;
drop policy if exists followups_public_select on public.followups;
create policy followups_public_select on public.followups for select using (true);

alter table public.maintenance_reminders
  add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
  add column if not exists status text not null default 'scheduled',
  alter column customer_id drop not null;
alter table public.maintenance_reminders drop constraint if exists maintenance_reminders_status_check;
alter table public.maintenance_reminders
  add constraint maintenance_reminders_status_check check (
    status in ('scheduled', 'reminded', 'booked', 'completed')
  );
alter table public.maintenance_reminders enable row level security;
drop policy if exists maintenance_reminders_public_select on public.maintenance_reminders;
create policy maintenance_reminders_public_select on public.maintenance_reminders for select using (true);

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
alter table public.notifications enable row level security;
drop policy if exists notifications_public_select on public.notifications;
create policy notifications_public_select on public.notifications for select using (true);
drop policy if exists notifications_public_insert on public.notifications;
create policy notifications_public_insert on public.notifications for insert with check (true);
drop policy if exists notifications_public_update on public.notifications;
create policy notifications_public_update on public.notifications for update using (true) with check (true);

-- =====================================================================
-- 4. SERVICE CATALOG (62 realistic Indian home service items across 10 categories)
-- =====================================================================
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
create index if not exists service_catalog_category_idx on public.service_catalog(category_id);
alter table public.service_catalog enable row level security;
drop policy if exists service_catalog_public_select on public.service_catalog;
create policy service_catalog_public_select on public.service_catalog for select using (true);

insert into public.service_catalog (
  category_id, problem_name, typical_min, typical_max, avg_duration_mins, diy_possible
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
    ('plumbing', 'Leaking tap', 300, 600, 30, true),
    ('plumbing', 'Clogged drain', 400, 900, 45, true),
    ('plumbing', 'Toilet flush tank repair', 400, 900, 45, false),
    ('plumbing', 'Burst or leaking pipe joint', 500, 1300, 60, false),
    ('plumbing', 'Washbasin or sink installation', 700, 1600, 90, false),
    ('plumbing', 'Overhead water tank cleaning', 800, 1800, 90, false),
    ('plumbing', 'Jet spray or health faucet replacement', 300, 650, 30, true),
    ('electrical', 'Tripped MCB', 200, 400, 30, true),
    ('electrical', 'Ceiling fan repair', 300, 700, 45, false),
    ('electrical', 'Switchboard repair', 300, 600, 45, false),
    ('electrical', 'Ceiling fan installation', 450, 900, 45, false),
    ('electrical', 'Inverter or UPS wiring check', 500, 1200, 60, false),
    ('electrical', 'Short circuit fault tracing', 600, 1500, 75, false),
    ('electrical', 'Tube light or LED panel replacement', 250, 550, 30, true),
    ('ac-repair', 'AC service', 500, 900, 60, false),
    ('ac-repair', 'AC gas refill', 2200, 3500, 90, false),
    ('ac-repair', 'AC not cooling diagnosis', 500, 1200, 60, false),
    ('ac-repair', 'AC foam jet deep service', 600, 1100, 60, false),
    ('ac-repair', 'AC water leakage fix', 450, 1000, 45, false),
    ('ac-repair', 'Split AC installation', 1400, 2500, 120, false),
    ('cleaning', 'Deep cleaning 2BHK', 2500, 4500, 240, false),
    ('cleaning', 'Bathroom deep cleaning', 500, 1200, 60, true),
    ('cleaning', 'Kitchen deep cleaning', 900, 2200, 120, false),
    ('cleaning', 'Sofa shampooing per 3-seater', 600, 1400, 60, false),
    ('cleaning', 'Balcony and window glass cleaning', 450, 1000, 60, true),
    ('cleaning', 'Mattress sanitization and vacuuming', 500, 1100, 60, false),
    ('carpentry', 'Carpenter door repair', 400, 900, 45, true),
    ('carpentry', 'Cupboard handle or channel fix', 450, 1000, 60, false),
    ('carpentry', 'Bed frame creak or leg repair', 600, 1400, 75, false),
    ('carpentry', 'Curtain rod and blind mounting', 350, 750, 45, true),
    ('carpentry', 'Modular kitchen drawer alignment', 500, 1200, 60, false),
    ('carpentry', 'Door lock replacement', 450, 1100, 45, false),
    ('pest-control', 'Pest control per room', 800, 1500, 60, false),
    ('pest-control', 'Cockroach gel treatment', 600, 1200, 45, false),
    ('pest-control', 'Termite anti-drill treatment', 2200, 5500, 150, false),
    ('pest-control', 'Bed bug spray treatment', 1200, 2800, 90, false),
    ('pest-control', 'Mosquito fogging and control', 600, 1300, 45, false),
    ('pest-control', 'Rodent entry proofing and baiting', 700, 1600, 60, false),
    ('painting', 'Wall painting per room', 3000, 6000, 360, false),
    ('painting', 'Damp wall waterproofing coat', 1500, 3500, 150, false),
    ('painting', 'Ceiling touch-up and putty repair', 900, 2000, 120, false),
    ('painting', 'Door and grill enamel painting', 700, 1600, 90, true),
    ('painting', 'Texture accent wall painting', 2500, 5500, 240, false),
    ('painting', 'Exterior balcony repainting', 1800, 4000, 180, false),
    ('appliance-repair', 'Geyser repair', 500, 1200, 45, false),
    ('appliance-repair', 'Washing machine not draining', 550, 1400, 60, false),
    ('appliance-repair', 'Refrigerator not cooling', 600, 1800, 60, false),
    ('appliance-repair', 'RO water purifier filter change', 700, 1800, 45, false),
    ('appliance-repair', 'Microwave oven not heating', 550, 1500, 60, false),
    ('appliance-repair', 'Chimney suction cleaning and repair', 600, 1400, 60, false),
    ('cooking', 'Cook per day', 600, 1200, 120, false),
    ('cooking', 'Party or family lunch chef', 1500, 3500, 240, false),
    ('cooking', 'Monthly home cook trial visit', 400, 800, 60, false),
    ('cooking', 'Tiffin meal prep for 4', 550, 1100, 90, false),
    ('cooking', 'Festival sweets and snacks cook', 1200, 2600, 180, false),
    ('cooking', 'Senior care dietary home cook', 700, 1300, 120, false),
    ('gardening', 'Balcony plant repotting and pruning', 450, 1000, 60, true),
    ('gardening', 'Lawn mowing and garden cleanup', 700, 1600, 90, false),
    ('gardening', 'Terrace kitchen garden setup', 1500, 3500, 150, false),
    ('gardening', 'Drip irrigation kit installation', 900, 2200, 90, false),
    ('gardening', 'Organic pest spray for plants', 400, 900, 45, true),
    ('gardening', 'Tree branch trimming', 800, 2000, 90, false)
) as v(category_slug, problem_name, typical_min, typical_max, avg_duration_mins, diy_possible)
join public.categories c on c.slug = v.category_slug
on conflict (problem_name) do update
set
  category_id = excluded.category_id,
  typical_min = excluded.typical_min,
  typical_max = excluded.typical_max,
  avg_duration_mins = excluded.avg_duration_mins,
  diy_possible = excluded.diy_possible;

-- =====================================================================
-- 5. DEMO SEED: 12 PROVIDERS ACROSS 5 CITIES + PROVIDER_SKILLS + SUBSCRIPTIONS + RATINGS
-- =====================================================================
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'providers_name_key'
      and conrelid = 'public.providers'::regclass
  ) then
    alter table public.providers
      add constraint providers_name_key unique (name);
  end if;
end $$;

insert into public.providers (
  name, phone, city_id, skills, lat, lng, rating, avg_response_mins, repeat_customer_pct,
  trust_score, available, subscription_status, bio, experience_years, photo_url,
  service_radius_km, price_per_visit, flagged
)
select
  v.name,
  v.phone,
  c.id,
  v.skills,
  v.lat,
  v.lng,
  v.rating,
  v.avg_response_mins,
  v.repeat_customer_pct,
  v.trust_score,
  true,
  'active',
  v.bio,
  v.experience_years,
  v.photo_url,
  v.service_radius_km,
  v.price_per_visit,
  false
from (
  values
    ('Konaseema Fixers', '+91 98480 10001', 'Amalapuram', array['plumbing', 'electrical'], 16.5787, 82.0064, 4.9, 12, 86, 92, 'Certified plumbing & electrical specialist serving Amalapuram homes for 9 years.', 9, 'https://api.dicebear.com/8.x/initials/svg?seed=KF', 20, 450),
    ('Godavari CoolTech', '+91 98480 10002', 'Amalapuram', array['ac-repair', 'appliance-repair'], 16.5820, 82.0110, 4.5, 22, 68, 80, 'Split AC, geyser, and washing machine technician across Konaseema.', 6, 'https://api.dicebear.com/8.x/initials/svg?seed=GC', 25, 550),
    ('Amalapuram Home Care', '+91 98480 10003', 'Amalapuram', array['carpentry', 'painting'], 16.5740, 82.0010, 3.3, 65, 25, 58, 'Local carpentry repairs and interior room touch-ups.', 3, 'https://api.dicebear.com/8.x/initials/svg?seed=AH', 18, 400),
    ('Kakinada Pipe & Volt', '+91 98480 10004', 'Kakinada', array['plumbing', 'electrical', 'carpentry'], 16.9891, 82.2475, 4.7, 16, 76, 87, 'Multi-skill home technician covering Kakinada port and residential areas.', 8, 'https://api.dicebear.com/8.x/initials/svg?seed=KP', 20, 500),
    ('Port City Pest & Clean', '+91 98480 10005', 'Kakinada', array['pest-control', 'cleaning'], 16.9930, 82.2510, 4.4, 28, 62, 77, 'Odour-free gel pest treatment and deep home sanitization.', 5, 'https://api.dicebear.com/8.x/initials/svg?seed=PC', 20, 700),
    ('Rajahmundry Rapid Pros', '+91 98480 10006', 'Rajahmundry', array['electrical', 'ac-repair'], 17.0005, 81.8040, 4.6, 19, 72, 85, 'Same-day MCB, fan, inverter, and AC repair crew.', 7, 'https://api.dicebear.com/8.x/initials/svg?seed=RR', 22, 500),
    ('Ananda Garden & Paint', '+91 98480 10007', 'Rajahmundry', array['painting', 'gardening'], 17.0050, 81.8090, 4.3, 32, 58, 74, 'Waterproofing, wall painting, and balcony garden care.', 5, 'https://api.dicebear.com/8.x/initials/svg?seed=AG', 20, 600),
    ('Banjara Hills Plumbing', '+91 98480 10008', 'Hyderabad', array['plumbing', 'appliance-repair'], 17.4156, 78.4347, 4.8, 15, 82, 90, 'Geyser, RO purifier, and concealed pipeline specialist.', 10, 'https://api.dicebear.com/8.x/initials/svg?seed=BH', 20, 550),
    ('Deccan Home Chefs', '+91 98480 10009', 'Hyderabad', array['cooking', 'cleaning'], 17.3850, 78.4867, 4.7, 18, 79, 86, 'Verified home cooks and kitchen deep-cleaning pros.', 6, 'https://api.dicebear.com/8.x/initials/svg?seed=DH', 18, 650),
    ('Andheri MultiFix Pro', '+91 98480 10010', 'Mumbai', array['plumbing', 'electrical', 'ac-repair'], 19.1197, 72.8464, 4.8, 14, 84, 91, 'Fast-response Mumbai technician for plumbing, wiring, and AC.', 11, 'https://api.dicebear.com/8.x/initials/svg?seed=AM', 18, 600),
    ('Bandra Wood & Paint', '+91 98480 10011', 'Mumbai', array['carpentry', 'painting'], 19.0596, 72.8295, 4.4, 29, 60, 76, 'Modular furniture hinges, latches, and room repainting.', 6, 'https://api.dicebear.com/8.x/initials/svg?seed=BW', 15, 700),
    ('Dadar NewGen Helpers', '+91 98480 10012', 'Mumbai', array['plumbing', 'cleaning'], 19.0178, 72.8478, 3.2, 68, 22, 57, 'New Mumbai service team handling drains, taps, and bathroom cleanups.', 2, 'https://api.dicebear.com/8.x/initials/svg?seed=DN', 15, 400)
) as v(name, phone, city_name, skills, lat, lng, rating, avg_response_mins, repeat_customer_pct, trust_score, bio, experience_years, photo_url, service_radius_km, price_per_visit)
join public.cities c on lower(c.name) = lower(v.city_name)
on conflict (name) do update
set
  bio = excluded.bio,
  experience_years = excluded.experience_years,
  photo_url = excluded.photo_url,
  service_radius_km = excluded.service_radius_km,
  price_per_visit = excluded.price_per_visit,
  lat = excluded.lat,
  lng = excluded.lng;

insert into public.provider_skills (provider_id, category_id, price_per_visit)
select p.id, c.id, p.price_per_visit
from public.providers p
cross join lateral unnest(p.skills) as s(slug)
join public.categories c on c.slug = s.slug
on conflict (provider_id, category_id) do nothing;

insert into public.subscriptions (provider_id, plan, status, trial_ends_at, current_period_end, amount)
select
  p.id,
  'monthly',
  case when p.trust_score >= 85 then 'active' else 'trialing' end,
  case when p.trust_score >= 85 then null else now() + interval '25 days' end,
  case when p.trust_score >= 85 then now() + interval '30 days' else null end,
  2000
from public.providers p
on conflict (provider_id) do nothing;

-- Ensure 10+ ratings for each of 5 showcase providers if they have < 10
insert into public.provider_ratings (provider_id, customer_name, rating, comment)
select
  p.id,
  'Verified Homeowner ' || g.n,
  case
    when p.trust_score >= 85 then case when g.n % 5 = 0 then 4 else 5 end
    when p.trust_score >= 70 then case when g.n % 4 = 0 then 3 else 4 end
    else case when g.n % 3 = 0 then 4 else 3 end
  end,
  case
    when p.trust_score >= 85 then 'Punctual arrival, clean work, exact estimate.'
    when p.trust_score >= 70 then 'Good service and fair pricing.'
    else 'Completed the repair; response took a bit longer.'
  end
from public.providers p
cross join generate_series(1, 10) as g(n)
where p.name in (
  'Konaseema Fixers',
  'Godavari CoolTech',
  'Amalapuram Home Care',
  'Andheri MultiFix Pro',
  'Dadar NewGen Helpers'
)
and not exists (
  select 1 from public.provider_ratings pr where pr.provider_id = p.id
);

notify pgrst, 'reload schema';
