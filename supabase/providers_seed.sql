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
