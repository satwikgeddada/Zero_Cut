import type { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseClient = ReturnType<typeof createSupabaseServerClient>;

export const categories = [
  ["Plumbing", "plumbing"],
  ["Electrical", "electrical"],
  ["AC Repair", "ac-repair"],
  ["Cleaning", "cleaning"],
  ["Carpentry", "carpentry"],
  ["Pest Control", "pest-control"],
  ["Painting", "painting"],
  ["Appliance Repair", "appliance-repair"],
  ["Cooking", "cooking"],
  ["Gardening", "gardening"],
] as const;

const providerSeed = [
  ["Ramesh Plumbing Works", "plumbing", "Bengaluru", 12.9716, 77.5946, 4.8, 18, 72, 92],
  ["Krishna LeakFix", "plumbing", "Mumbai", 19.0760, 72.8777, 4.5, 24, 68, 86],
  ["Sai Home Pipes", "plumbing", "Hyderabad", 17.3850, 78.4867, 4.3, 29, 61, 80],
  ["Asha Electricals", "electrical", "Bengaluru", 12.9352, 77.6245, 4.7, 22, 68, 89],
  ["PowerPro Electricians", "electrical", "Mumbai", 19.1136, 72.8697, 4.6, 21, 69, 88],
  ["Suresh LightWorks", "electrical", "Chennai", 13.0827, 80.2707, 4.4, 27, 64, 84],
  ["Cool Breeze AC Care", "ac-repair", "Bengaluru", 12.9141, 77.6101, 4.9, 15, 81, 95],
  ["ChillMax AC Experts", "ac-repair", "Mumbai", 19.0178, 72.8478, 4.8, 14, 83, 94],
  ["Vijay AC Solutions", "ac-repair", "Hyderabad", 17.4486, 78.3915, 4.5, 26, 70, 87],
  ["NeatNest Cleaning", "cleaning", "Bengaluru", 12.9784, 77.6408, 4.6, 28, 64, 87],
  ["Sparkle Home Services", "cleaning", "Mumbai", 19.2183, 72.9781, 4.5, 30, 62, 85],
  ["Lakshmi Clean Crew", "cleaning", "Chennai", 13.0674, 80.2376, 4.3, 35, 58, 79],
  ["Woodcraft Bengaluru", "carpentry", "Bengaluru", 13.0358, 77.5970, 4.5, 35, 61, 84],
  ["Andheri Wood Works", "carpentry", "Mumbai", 19.1197, 72.8464, 4.4, 34, 57, 82],
  ["Durga Furniture Care", "carpentry", "Vijayawada", 16.5062, 80.6480, 4.2, 38, 55, 78],
  ["SafeShield Pest Control", "pest-control", "Bengaluru", 12.9077, 77.5891, 4.7, 26, 75, 90],
  ["Zero Bugs Pest Control", "pest-control", "Mumbai", 19.0330, 73.0297, 4.7, 25, 74, 91],
  ["Namma Pest Solutions", "pest-control", "Coimbatore", 11.0168, 76.9558, 4.3, 31, 63, 82],
  ["Royal Brush Painters", "painting", "Mumbai", 19.0760, 72.8777, 4.6, 27, 66, 87],
  ["Amal House Painting", "painting", "Amalapuram", 16.5787, 82.0064, 4.4, 34, 60, 83],
  ["Vibrant Walls", "painting", "Jaipur", 26.9124, 75.7873, 4.2, 39, 56, 79],
  ["Varun Appliance Care", "appliance-repair", "Bengaluru", 12.9719, 77.6412, 4.7, 20, 73, 91],
  ["Meera Kitchen Repairs", "appliance-repair", "Pune", 18.5204, 73.8567, 4.5, 28, 67, 86],
  ["Sharma Appliance Works", "appliance-repair", "Delhi", 28.6139, 77.2090, 4.3, 32, 59, 81],
  ["Ananya Home Cook", "cooking", "Hyderabad", 17.3850, 78.4867, 4.8, 18, 76, 93],
  ["Priya Tiffin Kitchen", "cooking", "Mumbai", 19.0760, 72.8777, 4.6, 22, 71, 89],
  ["Ravi Family Chef", "cooking", "Delhi", 28.6139, 77.2090, 4.4, 29, 63, 84],
  ["GreenLeaf Gardens", "gardening", "Bengaluru", 12.9716, 77.5946, 4.7, 23, 72, 90],
  ["Babu Balcony Gardens", "gardening", "Chennai", 13.0827, 80.2707, 4.5, 30, 65, 86],
  ["Pune Garden Care", "gardening", "Pune", 18.5204, 73.8567, 4.3, 36, 60, 80],
  ["Varun MultiFix", "plumbing", "Bengaluru", 12.9698, 77.7499, 4.6, 25, 70, 88],
  ["Reliable Fix Mumbai", "electrical", "Mumbai", 19.0825, 72.8856, 4.5, 27, 67, 86],
];

const cityMeta: Record<string, { state: string; lat: number; lng: number }> = {
  Bengaluru: { state: "Karnataka", lat: 12.9716, lng: 77.5946 },
  Mumbai: { state: "Maharashtra", lat: 19.076, lng: 72.8777 },
  Hyderabad: { state: "Telangana", lat: 17.385, lng: 78.4867 },
  Chennai: { state: "Tamil Nadu", lat: 13.0827, lng: 80.2707 },
  Vijayawada: { state: "Andhra Pradesh", lat: 16.5062, lng: 80.648 },
  Coimbatore: { state: "Tamil Nadu", lat: 11.0168, lng: 76.9558 },
  Amalapuram: { state: "Andhra Pradesh", lat: 16.5787, lng: 82.0064 },
  Kakinada: { state: "Andhra Pradesh", lat: 16.9891, lng: 82.2475 },
  Rajahmundry: { state: "Andhra Pradesh", lat: 17.0005, lng: 81.804 },
  Jaipur: { state: "Rajasthan", lat: 26.9124, lng: 75.7873 },
  Pune: { state: "Maharashtra", lat: 18.5204, lng: 73.8567 },
  Delhi: { state: "Delhi", lat: 28.6139, lng: 77.209 },
};

export const regionalShowcaseProviders: Array<{
  name: string;
  phone: string;
  cityName: string;
  skills: string[];
  lat: number;
  lng: number;
  rating: number;
  response: number;
  repeat: number;
  trust: number;
  bio: string;
  experienceYears: number;
  photoUrl: string;
  radiusKm: number;
  pricePerVisit: number;
  subscriptionStatus: "active" | "trialing";
}> = [
  {
    name: "Konaseema Fixers",
    phone: "+91 98480 10001",
    cityName: "Amalapuram",
    skills: ["plumbing", "electrical"],
    lat: 16.5787,
    lng: 82.0064,
    rating: 4.9,
    response: 12,
    repeat: 86,
    trust: 92,
    bio: "Certified plumbing & electrical specialist serving Amalapuram homes for 9 years.",
    experienceYears: 9,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=KF",
    radiusKm: 20,
    pricePerVisit: 450,
    subscriptionStatus: "active",
  },
  {
    name: "Godavari CoolTech",
    phone: "+91 98480 10002",
    cityName: "Amalapuram",
    skills: ["ac-repair", "appliance-repair"],
    lat: 16.582,
    lng: 82.011,
    rating: 4.5,
    response: 22,
    repeat: 68,
    trust: 80,
    bio: "Split AC, geyser, and washing machine technician across Konaseema.",
    experienceYears: 6,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=GC",
    radiusKm: 25,
    pricePerVisit: 550,
    subscriptionStatus: "trialing",
  },
  {
    name: "Amalapuram Home Care",
    phone: "+91 98480 10003",
    cityName: "Amalapuram",
    skills: ["carpentry", "painting"],
    lat: 16.574,
    lng: 82.001,
    rating: 3.3,
    response: 65,
    repeat: 25,
    trust: 58,
    bio: "Local carpentry repairs and interior room touch-ups.",
    experienceYears: 3,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=AH",
    radiusKm: 18,
    pricePerVisit: 400,
    subscriptionStatus: "trialing",
  },
  {
    name: "Kakinada Pipe & Volt",
    phone: "+91 98480 10004",
    cityName: "Kakinada",
    skills: ["plumbing", "electrical", "carpentry"],
    lat: 16.9891,
    lng: 82.2475,
    rating: 4.7,
    response: 16,
    repeat: 76,
    trust: 87,
    bio: "Multi-skill home technician covering Kakinada port and residential areas.",
    experienceYears: 8,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=KP",
    radiusKm: 20,
    pricePerVisit: 500,
    subscriptionStatus: "active",
  },
  {
    name: "Port City Pest & Clean",
    phone: "+91 98480 10005",
    cityName: "Kakinada",
    skills: ["pest-control", "cleaning"],
    lat: 16.993,
    lng: 82.251,
    rating: 4.4,
    response: 28,
    repeat: 62,
    trust: 77,
    bio: "Odour-free gel pest treatment and deep home sanitization.",
    experienceYears: 5,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=PC",
    radiusKm: 20,
    pricePerVisit: 700,
    subscriptionStatus: "trialing",
  },
  {
    name: "Rajahmundry Rapid Pros",
    phone: "+91 98480 10006",
    cityName: "Rajahmundry",
    skills: ["electrical", "ac-repair"],
    lat: 17.0005,
    lng: 81.804,
    rating: 4.6,
    response: 19,
    repeat: 72,
    trust: 85,
    bio: "Same-day MCB, fan, inverter, and AC repair crew.",
    experienceYears: 7,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=RR",
    radiusKm: 22,
    pricePerVisit: 500,
    subscriptionStatus: "active",
  },
  {
    name: "Ananda Garden & Paint",
    phone: "+91 98480 10007",
    cityName: "Rajahmundry",
    skills: ["painting", "gardening"],
    lat: 17.005,
    lng: 81.809,
    rating: 4.3,
    response: 32,
    repeat: 58,
    trust: 74,
    bio: "Waterproofing, wall painting, and balcony garden care.",
    experienceYears: 5,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=AG",
    radiusKm: 20,
    pricePerVisit: 600,
    subscriptionStatus: "trialing",
  },
  {
    name: "Banjara Hills Plumbing",
    phone: "+91 98480 10008",
    cityName: "Hyderabad",
    skills: ["plumbing", "appliance-repair"],
    lat: 17.4156,
    lng: 78.4347,
    rating: 4.8,
    response: 15,
    repeat: 82,
    trust: 90,
    bio: "Geyser, RO purifier, and concealed pipeline specialist.",
    experienceYears: 10,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=BH",
    radiusKm: 20,
    pricePerVisit: 550,
    subscriptionStatus: "active",
  },
  {
    name: "Deccan Home Chefs",
    phone: "+91 98480 10009",
    cityName: "Hyderabad",
    skills: ["cooking", "cleaning"],
    lat: 17.385,
    lng: 78.4867,
    rating: 4.7,
    response: 18,
    repeat: 79,
    trust: 86,
    bio: "Verified home cooks and kitchen deep-cleaning pros.",
    experienceYears: 6,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=DH",
    radiusKm: 18,
    pricePerVisit: 650,
    subscriptionStatus: "active",
  },
  {
    name: "Andheri MultiFix Pro",
    phone: "+91 98480 10010",
    cityName: "Mumbai",
    skills: ["plumbing", "electrical", "ac-repair"],
    lat: 19.1197,
    lng: 72.8464,
    rating: 4.8,
    response: 14,
    repeat: 84,
    trust: 91,
    bio: "Fast-response Mumbai technician for plumbing, wiring, and AC.",
    experienceYears: 11,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=AM",
    radiusKm: 18,
    pricePerVisit: 600,
    subscriptionStatus: "active",
  },
  {
    name: "Bandra Wood & Paint",
    phone: "+91 98480 10011",
    cityName: "Mumbai",
    skills: ["carpentry", "painting"],
    lat: 19.0596,
    lng: 72.8295,
    rating: 4.4,
    response: 29,
    repeat: 60,
    trust: 76,
    bio: "Modular furniture hinges, latches, and room repainting.",
    experienceYears: 6,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=BW",
    radiusKm: 15,
    pricePerVisit: 700,
    subscriptionStatus: "trialing",
  },
  {
    name: "Dadar NewGen Helpers",
    phone: "+91 98480 10012",
    cityName: "Mumbai",
    skills: ["plumbing", "cleaning"],
    lat: 19.0178,
    lng: 72.8478,
    rating: 3.2,
    response: 68,
    repeat: 22,
    trust: 57,
    bio: "New Mumbai service team handling drains, taps, and bathroom cleanups.",
    experienceYears: 2,
    photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=DN",
    radiusKm: 15,
    pricePerVisit: 400,
    subscriptionStatus: "trialing",
  },
];

export async function ensureDemoSeed(supabase: SupabaseClient) {
  const { data: catRows } = await supabase
    .from("categories")
    .upsert(
      categories.map(([name, slug]) => ({ name, slug })),
      { onConflict: "slug" }
    )
    .select("id, slug");

  const categoryIdBySlug = Object.fromEntries(
    (catRows || []).map((c) => [c.slug, c.id])
  );

  const citiesNeeded = Object.keys(cityMeta);
  const cityRows: Record<string, string> = {};
  for (const name of citiesNeeded) {
    const { data } = await supabase
      .from("cities")
      .select("id")
      .ilike("name", name)
      .limit(1)
      .maybeSingle();
    if (data?.id) {
      cityRows[name] = data.id;
    } else {
      const meta = cityMeta[name];
      const { data: createdCity } = await supabase
        .from("cities")
        .insert({
          name,
          state: meta.state,
          slug: name.toLowerCase().replace(/\s+/g, "-"),
          lat: meta.lat,
          lng: meta.lng,
        })
        .select("id")
        .maybeSingle();
      if (createdCity?.id) cityRows[name] = createdCity.id;
    }
  }

  const { count } = await supabase
    .from("providers")
    .select("id", { count: "exact", head: true });

  if ((count || 0) > 0) return;

  let fallbackCityId = Object.values(cityRows)[0];
  if (!fallbackCityId) {
    const { data } = await supabase
      .from("cities")
      .insert({
        name: "Mumbai",
        state: "Maharashtra",
        slug: `mumbai-${Date.now().toString(36)}`,
        lat: 19.076,
        lng: 72.8777,
      })
      .select("id")
      .maybeSingle();
    fallbackCityId = data?.id;
  }

  const basePayloads = providerSeed.map(
    ([name, skill, cityName, lat, lng, rating, response, repeat, trust]) => ({
      name: String(name),
      city_id: cityRows[String(cityName)] || fallbackCityId,
      skills:
        name === "Varun MultiFix"
          ? ["plumbing", "electrical"]
          : name === "Reliable Fix Mumbai"
            ? ["electrical", "ac-repair"]
            : [String(skill)],
      phone: "+91 90000 00000",
      lat: Number(lat),
      lng: Number(lng),
      rating: Number(rating),
      avg_response_mins: Number(response),
      repeat_customer_pct: Number(repeat),
      trust_score: Number(trust),
      available: true,
      subscription_status: "active",
      bio: `Verified ${String(skill).replace("-", " ")} specialist in ${String(cityName)}.`,
      experience_years: Number(trust) >= 85 ? 8 : 5,
      photo_url: `https://api.dicebear.com/8.x/initials/svg?seed=${encodeURIComponent(String(name).slice(0, 2).toUpperCase())}`,
      service_radius_km: 18,
      price_per_visit: 500,
    })
  );

  const regionalPayloads = regionalShowcaseProviders.map((p) => ({
    name: p.name,
    city_id: cityRows[p.cityName] || fallbackCityId,
    skills: p.skills,
    phone: p.phone,
    lat: p.lat,
    lng: p.lng,
    rating: p.rating,
    avg_response_mins: p.response,
    repeat_customer_pct: p.repeat,
    trust_score: p.trust,
    available: true,
    subscription_status: p.subscriptionStatus,
    bio: p.bio,
    experience_years: p.experienceYears,
    photo_url: p.photoUrl,
    service_radius_km: p.radiusKm,
    price_per_visit: p.pricePerVisit,
  }));

  const { data: insertedProviders } = await supabase
    .from("providers")
    .upsert([...basePayloads, ...regionalPayloads], { onConflict: "name" })
    .select("id, name, skills, price_per_visit, subscription_status, trust_score");

  if (insertedProviders && insertedProviders.length > 0) {
    const skillRows: Array<{
      provider_id: string;
      category_id: string;
      price_per_visit: number | null;
    }> = [];
    const subRows: Array<{
      provider_id: string;
      plan: string;
      status: string;
      trial_ends_at: string | null;
      current_period_end: string | null;
      amount: number;
    }> = [];

    for (const prov of insertedProviders) {
      for (const slug of prov.skills || []) {
        const catId = categoryIdBySlug[slug];
        if (catId) {
          skillRows.push({
            provider_id: prov.id,
            category_id: catId,
            price_per_visit: prov.price_per_visit ?? 500,
          });
        }
      }
      const isTrial = prov.subscription_status === "trialing";
      subRows.push({
        provider_id: prov.id,
        plan: "monthly",
        status: isTrial ? "trialing" : "active",
        trial_ends_at: isTrial
          ? new Date(Date.now() + 25 * 86400000).toISOString()
          : null,
        current_period_end: isTrial
          ? null
          : new Date(Date.now() + 30 * 86400000).toISOString(),
        amount: 2000,
      });
    }

    if (skillRows.length > 0) {
      await supabase
        .from("provider_skills")
        .upsert(skillRows, { onConflict: "provider_id,category_id" });
    }
    if (subRows.length > 0) {
      await supabase
        .from("subscriptions")
        .upsert(subRows, { onConflict: "provider_id" });
    }
  }

  let { data: customer } = await supabase
    .from("customers")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (!customer) {
    const { data: insertedCustomer } = await supabase
      .from("customers")
      .insert({
        name: "Aarav Sharma",
        phone: "+91 98765 43010",
        city_id: fallbackCityId,
      })
      .select("id")
      .maybeSingle();
    customer = insertedCustomer;
  }

  const firstThree = (insertedProviders || []).filter((provider) =>
    ["Ramesh Plumbing Works", "Asha Electricals", "Cool Breeze AC Care"].includes(provider.name)
  );

  if (customer && firstThree.length > 0) {
    for (const provider of firstThree) {
      for (let month = 1; month <= 6; month += 1) {
        for (let jobNumber = 1; jobNumber <= 3; jobNumber += 1) {
          const date = new Date();
          date.setMonth(date.getMonth() - month);
          await supabase.from("jobs").insert({
            customer_id: customer.id,
            city_id: fallbackCityId,
            description: "Completed recurring home service",
            status: "completed",
            provider_id: provider.id,
            price_min: 700,
            price_max: 1100,
            final_amount: 850 + month * 50,
            created_at: date.toISOString(),
            completed_at: date.toISOString(),
          });
        }
      }
    }
  }
}
