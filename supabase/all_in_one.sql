-- ===== supabase\migrations\20261215000100_initial.sql =====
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


-- ===== supabase\migrations\20261215000200_job_status.sql =====
alter table public.jobs drop constraint if exists jobs_status_check;

alter table public.jobs
  add constraint jobs_status_check check (
    status in (
      'pending',
      'diagnosed',
      'matched',
      'requested',
      'accepted',
      'on_the_way',
      'in_progress',
      'completed',
      'cancelled'
    )
  );


-- ===== supabase\migrations\20261215000300_city_coordinates.sql =====
alter table public.cities
  add column if not exists lat double precision,
  add column if not exists lng double precision;


-- ===== supabase\migrations\20261215000400_india_data.sql =====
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


-- ===== supabase\cities_seed.sql =====
create unique index if not exists cities_lower_name_unique
  on public.cities (lower(name));

insert into public.cities (name, state, slug, lat, lng) values
  ('Mumbai','Maharashtra','mumbai',19.0760,72.8777),
  ('Delhi','Delhi','delhi',28.6139,77.2090),
  ('Bengaluru','Karnataka','bengaluru',12.9716,77.5946),
  ('Hyderabad','Telangana','hyderabad',17.3850,78.4867),
  ('Ahmedabad','Gujarat','ahmedabad',23.0225,72.5714),
  ('Chennai','Tamil Nadu','chennai',13.0827,80.2707),
  ('Kolkata','West Bengal','kolkata',22.5726,88.3639),
  ('Pune','Maharashtra','pune',18.5204,73.8567),
  ('Jaipur','Rajasthan','jaipur',26.9124,75.7873),
  ('Surat','Gujarat','surat',21.1702,72.8311),
  ('Lucknow','Uttar Pradesh','lucknow',26.8467,80.9462),
  ('Kanpur','Uttar Pradesh','kanpur',26.4499,80.3319),
  ('Nagpur','Maharashtra','nagpur',21.1458,79.0882),
  ('Indore','Madhya Pradesh','indore',22.7196,75.8577),
  ('Thane','Maharashtra','thane',19.2183,72.9781),
  ('Bhopal','Madhya Pradesh','bhopal',23.2599,77.4126),
  ('Visakhapatnam','Andhra Pradesh','visakhapatnam',17.6868,83.2185),
  ('Patna','Bihar','patna',25.5941,85.1376),
  ('Vadodara','Gujarat','vadodara',22.3072,73.1812),
  ('Ghaziabad','Uttar Pradesh','ghaziabad',28.6692,77.4538),
  ('Ludhiana','Punjab','ludhiana',30.9010,75.8573),
  ('Agra','Uttar Pradesh','agra',27.1767,78.0081),
  ('Nashik','Maharashtra','nashik',19.9975,73.7898),
  ('Faridabad','Haryana','faridabad',28.4089,77.3178),
  ('Meerut','Uttar Pradesh','meerut',28.9845,77.7064),
  ('Rajkot','Gujarat','rajkot',22.3039,70.8022),
  ('Varanasi','Uttar Pradesh','varanasi',25.3176,82.9739),
  ('Srinagar','Jammu and Kashmir','srinagar',34.0837,74.7973),
  ('Aurangabad','Maharashtra','aurangabad',19.8762,75.3433),
  ('Dhanbad','Jharkhand','dhanbad',23.7957,86.4304),
  ('Amritsar','Punjab','amritsar',31.6340,74.8723),
  ('Navi Mumbai','Maharashtra','navi-mumbai',19.0330,73.0297),
  ('Allahabad','Uttar Pradesh','prayagraj',25.4358,81.8463),
  ('Ranchi','Jharkhand','ranchi',23.3441,85.3096),
  ('Howrah','West Bengal','howrah',22.5958,88.2636),
  ('Coimbatore','Tamil Nadu','coimbatore',11.0168,76.9558),
  ('Jabalpur','Madhya Pradesh','jabalpur',23.1815,79.9864),
  ('Gwalior','Madhya Pradesh','gwalior',26.2183,78.1828),
  ('Vijayawada','Andhra Pradesh','vijayawada',16.5062,80.6480),
  ('Jodhpur','Rajasthan','jodhpur',26.2389,73.0243),
  ('Madurai','Tamil Nadu','madurai',9.9252,78.1198),
  ('Raipur','Chhattisgarh','raipur',21.2514,81.6296),
  ('Kota','Rajasthan','kota',25.2138,75.8648),
  ('Guwahati','Assam','guwahati',26.1445,91.7362),
  ('Chandigarh','Chandigarh','chandigarh',30.7333,76.7794),
  ('Solapur','Maharashtra','solapur',17.6599,75.9064),
  ('Hubballi','Karnataka','hubballi',15.3647,75.1240),
  ('Mysuru','Karnataka','mysuru',12.2958,76.6394),
  ('Tiruchirappalli','Tamil Nadu','tiruchirappalli',10.7905,78.7047),
  ('Bareilly','Uttar Pradesh','bareilly',28.3670,79.4304),
  ('Aligarh','Uttar Pradesh','aligarh',27.8974,78.0880),
  ('Tiruppur','Tamil Nadu','tiruppur',11.1085,77.3411),
  ('Moradabad','Uttar Pradesh','moradabad',28.8386,78.7733),
  ('Gurugram','Haryana','gurugram',28.4595,77.0266),
  ('Noida','Uttar Pradesh','noida',28.5355,77.3910),
  ('Jalandhar','Punjab','jalandhar',31.3260,75.5762),
  ('Bhubaneswar','Odisha','bhubaneswar',20.2961,85.8245),
  ('Salem','Tamil Nadu','salem',11.6643,78.1460),
  ('Warangal','Telangana','warangal',17.9689,79.5941),
  ('Mira-Bhayandar','Maharashtra','mira-bhayandar',19.2952,72.8544),
  ('Thiruvananthapuram','Kerala','thiruvananthapuram',8.5241,76.9366),
  ('Bhiwandi','Maharashtra','bhiwandi',19.2813,73.0483),
  ('Saharanpur','Uttar Pradesh','saharanpur',29.9680,77.5552),
  ('Gorakhpur','Uttar Pradesh','gorakhpur',26.7606,83.3732),
  ('Guntur','Andhra Pradesh','guntur',16.3067,80.4365),
  ('Bikaner','Rajasthan','bikaner',28.0229,73.3119),
  ('Amravati','Maharashtra','amravati',20.9374,77.7796),
  ('Noida','Uttar Pradesh','noida-sector-18',28.5355,77.3910),
  ('Jamshedpur','Jharkhand','jamshedpur',22.8046,86.2029),
  ('Bhilai','Chhattisgarh','bhilai',21.1938,81.3509),
  ('Cuttack','Odisha','cuttack',20.4625,85.8830),
  ('Firozabad','Uttar Pradesh','firozabad',27.1591,78.3949),
  ('Kochi','Kerala','kochi',9.9312,76.2673),
  ('Nellore','Andhra Pradesh','nellore',14.4426,79.9865),
  ('Bhavnagar','Gujarat','bhavnagar',21.7645,72.1519),
  ('Dehradun','Uttarakhand','dehradun',30.3165,78.0322),
  ('Durgapur','West Bengal','durgapur',23.5204,87.3119),
  ('Asansol','West Bengal','asansol',23.6739,86.9524),
  ('Rourkela','Odisha','rourkela',22.2604,84.8536),
  ('Nanded','Maharashtra','nanded',19.1383,77.3210),
  ('Kolhapur','Maharashtra','kolhapur',16.7050,74.2433),
  ('Ajmer','Rajasthan','ajmer',26.4499,74.6399),
  ('Akola','Maharashtra','akola',20.7059,77.0219),
  ('Gulbarga','Karnataka','kalaburagi',17.3297,76.8343),
  ('Jamnagar','Gujarat','jamnagar',22.4707,70.0577),
  ('Ujjain','Madhya Pradesh','ujjain',23.1765,75.7885),
  ('Loni','Uttar Pradesh','loni',28.7330,77.2800),
  ('Siliguri','West Bengal','siliguri',26.7271,88.3953),
  ('Jhansi','Uttar Pradesh','jhansi',25.4484,78.5685),
  ('Ulhasnagar','Maharashtra','ulhasnagar',19.2183,73.1645),
  ('Jammu','Jammu and Kashmir','jammu',32.7266,74.8570),
  ('Sangli','Maharashtra','sangli',16.8524,74.5815),
  ('Mangalore','Karnataka','mangaluru',12.9141,74.8560),
  ('Erode','Tamil Nadu','erode',11.3410,77.7172),
  ('Belgaum','Karnataka','belagavi',15.8497,74.4977),
  ('Ambattur','Tamil Nadu','ambattur',13.1143,80.1548),
  ('Tirunelveli','Tamil Nadu','tirunelveli',8.7139,77.7567),
  ('Malegaon','Maharashtra','malegaon',20.5579,74.5089),
  ('Gaya','Bihar','gaya',24.7955,84.9994),
  ('Jalgaon','Maharashtra','jalgaon',21.0077,75.5626),
  ('Udaipur','Rajasthan','udaipur',24.5854,73.7125),
  ('Maheshtala','West Bengal','maheshtala',22.5090,88.2480),
  ('Amalapuram','Andhra Pradesh','amalapuram',16.5787,82.0064),
  ('Kakinada','Andhra Pradesh','kakinada',16.9891,82.2475),
  ('Rajahmundry','Andhra Pradesh','rajahmundry',17.0005,81.8040),
  ('Shimla','Himachal Pradesh','shimla',31.1048,77.1734),
  ('Aizawl','Mizoram','aizawl',23.7271,92.7176),
  ('Kavaratti','Lakshadweep','kavaratti',10.5593,72.6358),
  ('Panaji','Goa','panaji',15.4909,73.8278),
  ('Port Blair','Andaman and Nicobar Islands','port-blair',11.6234,92.7265),
  ('Gangtok','Sikkim','gangtok',27.3389,88.6065),
  ('Dispur','Assam','dispur',26.1433,91.7898),
  ('Shillong','Meghalaya','shillong',25.5788,91.8933),
  ('Imphal','Manipur','imphal',24.8170,93.9368),
  ('Agartala','Tripura','agartala',23.8315,91.2868),
  ('Kohima','Nagaland','kohima',25.6747,94.1086),
  ('Itanagar','Arunachal Pradesh','itanagar',27.0844,93.6053),
  ('Raipur','Chhattisgarh','raipur-alt',21.2514,81.6296)
on conflict (name) do nothing;


-- ===== supabase\providers_seed.sql =====
insert into public.categories (name, slug) values
  ('Plumbing','plumbing'),
  ('Electrical','electrical'),
  ('AC Repair','ac-repair'),
  ('Cleaning','cleaning'),
  ('Carpentry','carpentry'),
  ('Pest Control','pest-control'),
  ('Painting','painting'),
  ('Appliance Repair','appliance-repair'),
  ('Cooking','cooking'),
  ('Gardening','gardening')
on conflict (slug) do nothing;

with provider_seed(name, city_name, skills, phone, lat, lng, rating, response_mins, repeat_pct, trust_score) as (
  values
  ('Ramesh Plumbing Works','Bengaluru',array['plumbing'],'+91 90000 10001',12.9716,77.5946,4.8,18,72,92),
  ('Krishna LeakFix','Mumbai',array['plumbing'],'+91 90000 10002',19.0760,72.8777,4.5,24,68,86),
  ('Sai Home Pipes','Hyderabad',array['plumbing'],'+91 90000 10003',17.3850,78.4867,4.3,29,61,80),
  ('Asha Electricals','Bengaluru',array['electrical'],'+91 90000 10004',12.9352,77.6245,4.7,22,68,89),
  ('PowerPro Electricians','Mumbai',array['electrical'],'+91 90000 10005',19.1136,72.8697,4.6,21,69,88),
  ('Suresh LightWorks','Chennai',array['electrical'],'+91 90000 10006',13.0827,80.2707,4.4,27,64,84),
  ('Cool Breeze AC Care','Bengaluru',array['ac-repair'],'+91 90000 10007',12.9141,77.6101,4.9,15,81,95),
  ('ChillMax AC Experts','Mumbai',array['ac-repair'],'+91 90000 10008',19.0178,72.8478,4.8,14,83,94),
  ('Vijay AC Solutions','Hyderabad',array['ac-repair'],'+91 90000 10009',17.4486,78.3915,4.5,26,70,87),
  ('NeatNest Cleaning','Bengaluru',array['cleaning'],'+91 90000 10010',12.9784,77.6408,4.6,28,64,87),
  ('Sparkle Home Services','Mumbai',array['cleaning'],'+91 90000 10011',19.2183,72.9781,4.5,30,62,85),
  ('Lakshmi Clean Crew','Chennai',array['cleaning'],'+91 90000 10012',13.0674,80.2376,4.3,35,58,79),
  ('Woodcraft Bengaluru','Bengaluru',array['carpentry'],'+91 90000 10013',13.0358,77.5970,4.5,35,61,84),
  ('Andheri Wood Works','Mumbai',array['carpentry'],'+91 90000 10014',19.1197,72.8464,4.4,34,57,82),
  ('Durga Furniture Care','Vijayawada',array['carpentry'],'+91 90000 10015',16.5062,80.6480,4.2,38,55,78),
  ('SafeShield Pest Control','Bengaluru',array['pest-control'],'+91 90000 10016',12.9077,77.5891,4.7,26,75,90),
  ('Zero Bugs Pest Control','Mumbai',array['pest-control'],'+91 90000 10017',19.0330,73.0297,4.7,25,74,91),
  ('Namma Pest Solutions','Coimbatore',array['pest-control'],'+91 90000 10018',11.0168,76.9558,4.3,31,63,82),
  ('Royal Brush Painters','Mumbai',array['painting'],'+91 90000 10019',19.0760,72.8777,4.6,27,66,87),
  ('Amal House Painting','Amalapuram',array['painting'],'+91 90000 10020',16.5787,82.0064,4.4,34,60,83),
  ('Vibrant Walls','Jaipur',array['painting'],'+91 90000 10021',26.9124,75.7873,4.2,39,56,79),
  ('Varun Appliance Care','Bengaluru',array['appliance-repair'],'+91 90000 10022',12.9719,77.6412,4.7,20,73,91),
  ('Meera Kitchen Repairs','Pune',array['appliance-repair'],'+91 90000 10023',18.5204,73.8567,4.5,28,67,86),
  ('Sharma Appliance Works','Delhi',array['appliance-repair'],'+91 90000 10024',28.6139,77.2090,4.3,32,59,81),
  ('Ananya Home Cook','Hyderabad',array['cooking'],'+91 90000 10025',17.3850,78.4867,4.8,18,76,93),
  ('Priya Tiffin Kitchen','Mumbai',array['cooking'],'+91 90000 10026',19.0760,72.8777,4.6,22,71,89),
  ('Ravi Family Chef','Delhi',array['cooking'],'+91 90000 10027',28.6139,77.2090,4.4,29,63,84),
  ('GreenLeaf Gardens','Bengaluru',array['gardening'],'+91 90000 10028',12.9716,77.5946,4.7,23,72,90),
  ('Babu Balcony Gardens','Chennai',array['gardening'],'+91 90000 10029',13.0827,80.2707,4.5,30,65,86),
  ('Pune Garden Care','Pune',array['gardening'],'+91 90000 10030',18.5204,73.8567,4.3,36,60,80),
  ('Varun MultiFix','Bengaluru',array['plumbing','electrical'],'+91 90000 10031',12.9698,77.7499,4.6,25,70,88),
  ('Reliable Fix Mumbai','Mumbai',array['electrical','ac-repair'],'+91 90000 10032',19.0825,72.8856,4.5,27,67,86)
)
insert into public.providers (
  name, city_id, skills, phone, lat, lng, rating, avg_response_mins,
  repeat_customer_pct, trust_score, available, subscription_status
)
select
  seed.name,
  cities.id,
  seed.skills,
  seed.phone,
  seed.lat,
  seed.lng,
  seed.rating,
  seed.response_mins,
  seed.repeat_pct,
  seed.trust_score,
  true,
  'active'
from provider_seed seed
join public.cities on lower(cities.name) = lower(seed.city_name)
on conflict (name) do nothing;


-- ===== supabase\seed.sql =====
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


