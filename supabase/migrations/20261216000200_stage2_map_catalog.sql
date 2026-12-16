-- Stage 2: Map location columns on jobs + service_catalog price guide

alter table public.jobs
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table public.providers
  add column if not exists service_radius_km integer,
  add column if not exists price_per_visit integer;

alter table public.providers
  drop constraint if exists providers_subscription_check;

alter table public.providers
  add constraint providers_subscription_check check (
    subscription_status in ('active', 'inactive', 'expired', 'trialing')
  );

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
  on public.service_catalog
  for select
  using (true);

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

with seed(category_slug, problem_name, typical_min, typical_max, avg_duration_mins, diy_possible) as (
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
)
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
  s.problem_name,
  s.typical_min,
  s.typical_max,
  s.avg_duration_mins,
  s.diy_possible
from seed s
join public.categories c on c.slug = s.category_slug
on conflict (problem_name) do update
set
  category_id = excluded.category_id,
  typical_min = excluded.typical_min,
  typical_max = excluded.typical_max,
  avg_duration_mins = excluded.avg_duration_mins,
  diy_possible = excluded.diy_possible;
