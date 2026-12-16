insert into public.cities (name, state, slug) values
  ('Bengaluru', 'Karnataka', 'bengaluru'),
  ('Mumbai', 'Maharashtra', 'mumbai')
on conflict (name) do nothing;

insert into public.categories (name, slug) values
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

insert into public.customers (name, phone, city_id)
select
  'Aarav Sharma',
  '+91 98765 43010',
  (select id from public.cities where slug = 'bengaluru')
where not exists (
  select 1
  from public.customers
  where phone = '+91 98765 43010'
);

insert into public.customers (name, phone, city_id)
select
  'Meera Nair',
  '+91 98210 78124',
  (select id from public.cities where slug = 'mumbai')
where not exists (
  select 1
  from public.customers
  where phone = '+91 98210 78124'
);

with seed(name, city_slug, skills, lat, lng, rating, response_mins, repeat_pct, trust_score, available, subscription_status) as (
  values
    ('Ramesh Plumbing Works', 'bengaluru', array['plumbing'], 12.9716, 77.5946, 4.8, 18, 72, 92, true, 'active'),
    ('Asha Electrical Services', 'bengaluru', array['electrical'], 12.9352, 77.6245, 4.7, 22, 68, 89, true, 'active'),
    ('Cool Breeze AC Care', 'bengaluru', array['ac-repair'], 12.9141, 77.6101, 4.9, 15, 81, 95, true, 'active'),
    ('NeatNest Cleaning', 'bengaluru', array['cleaning'], 12.9784, 77.6408, 4.6, 28, 64, 87, true, 'active'),
    ('Woodcraft Bengaluru', 'bengaluru', array['carpentry'], 13.0358, 77.5970, 4.5, 35, 61, 84, true, 'active'),
    ('SafeShield Pest Control', 'bengaluru', array['pest-control'], 12.9077, 77.5891, 4.7, 26, 75, 90, true, 'active'),
    ('Varun Home Repairs', 'bengaluru', array['plumbing', 'electrical'], 12.9698, 77.7499, 4.4, 31, 58, 81, true, 'active'),
    ('SparkyFix Solutions', 'bengaluru', array['electrical', 'ac-repair'], 12.8456, 77.6600, 4.6, 24, 70, 88, true, 'inactive'),
    ('Green Shine Cleaners', 'bengaluru', array['cleaning', 'pest-control'], 13.0129, 77.6770, 4.3, 38, 54, 78, true, 'active'),
    ('Urban Carpentry Lab', 'bengaluru', array['carpentry', 'plumbing'], 12.9629, 77.5681, 4.5, 29, 66, 85, false, 'active'),
    ('Mumbai Metro Plumbing', 'mumbai', array['plumbing'], 19.0760, 72.8777, 4.8, 16, 77, 93, true, 'active'),
    ('PowerPro Electricians', 'mumbai', array['electrical'], 19.1136, 72.8697, 4.7, 21, 69, 90, true, 'active'),
    ('ChillMax AC Experts', 'mumbai', array['ac-repair'], 19.0178, 72.8478, 4.9, 14, 83, 96, true, 'active'),
    ('Sparkle Home Services', 'mumbai', array['cleaning'], 19.2183, 72.9781, 4.6, 30, 62, 86, true, 'active'),
    ('Andheri Wood Works', 'mumbai', array['carpentry'], 19.1197, 72.8464, 4.4, 34, 57, 82, true, 'active'),
    ('Zero Bugs Pest Control', 'mumbai', array['pest-control'], 19.0330, 73.0297, 4.7, 25, 74, 91, true, 'active'),
    ('Reliable Fix Mumbai', 'mumbai', array['plumbing', 'electrical'], 19.0825, 72.8856, 4.5, 27, 67, 86, true, 'active'),
    ('Coastal AC & Electrical', 'mumbai', array['ac-repair', 'electrical'], 19.2307, 72.8567, 4.6, 23, 71, 89, false, 'active'),
    ('CityCare Cleaning Crew', 'mumbai', array['cleaning', 'pest-control'], 19.1860, 72.8342, 4.3, 39, 52, 76, true, 'inactive'),
    ('Master Carpenter Dadar', 'mumbai', array['carpentry', 'cleaning'], 19.0177, 72.8431, 4.5, 32, 63, 83, true, 'active')
)
insert into public.providers (
  name,
  city_id,
  skills,
  lat,
  lng,
  rating,
  avg_response_mins,
  repeat_customer_pct,
  trust_score,
  available,
  subscription_status
)
select
  seed.name,
  cities.id,
  seed.skills,
  seed.lat,
  seed.lng,
  seed.rating,
  seed.response_mins,
  seed.repeat_pct,
  seed.trust_score,
  seed.available,
  seed.subscription_status
from seed
join public.cities on cities.slug = seed.city_slug
on conflict (name) do nothing;

-- Six months of completed job history for three Bengaluru providers.
insert into public.jobs (
  customer_id,
  city_id,
  description,
  status,
  provider_id,
  price_min,
  price_max,
  final_amount,
  created_at,
  completed_at
)
select
  customer.id,
  provider.city_id,
  case provider.skills[1]
    when 'plumbing' then 'Kitchen tap leak and pipe inspection'
    when 'electrical' then 'Switchboard repair and wiring inspection'
    else 'Routine AC service and filter cleaning'
  end,
  'completed',
  provider.id,
  700 + (history.month_number * 50),
  1100 + (history.month_number * 75),
  850 + (history.month_number * 60),
  now() - ((history.month_number * 30 + history.job_number * 2) || ' days')::interval,
  now() - ((history.month_number * 30 + history.job_number * 2 - 1) || ' days')::interval
from public.providers provider
cross join (
  select month_number, job_number
  from generate_series(1, 6) as month_number
  cross join generate_series(1, 3) as job_number
) as history
cross join lateral (
  select id
  from public.customers
  order by created_at
  limit 1
) as customer
where provider.name in (
  'Ramesh Plumbing Works',
  'Asha Electrical Services',
  'Cool Breeze AC Care'
) and not exists (
  select 1
  from public.jobs
  where provider_id = provider.id
    and status = 'completed'
);
