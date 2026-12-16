import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const baseUrl = process.argv[2] || "http://localhost:3000";

function loadEnv() {
  const values = {};
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) values[match[1].trim()] = match[2].trim();
  }
  return values;
}

const env = loadEnv();
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let failures = 0;
function report(name, pass, evidence) {
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}`);
  console.log(`  ${evidence}`);
  if (!pass) failures++;
}

const stamp = Date.now();
const createdProviderIds = [];
const createdUserIds = [];
const createdJobIds = [];

// Coordinates in a remote area near Kakinada/Amalapuram delta for isolated radius testing
// Test origin: 16.5787, 82.0064 (Amalapuram)
// Let's use an isolated coordinate cluster over Bay of Bengal / coastal spot where no seed providers exist
// Cluster origin: 15.8000, 81.2000
const originLat = 15.8;
const originLng = 81.2;

try {
  // Ensure a city exists for provider foreign key
  const { data: city } = await admin
    .from("cities")
    .select("id")
    .limit(1)
    .maybeSingle();

  const cityId = city?.id || null;

  // Create an auth user for expired-trial provider so it behaves like a real subscribed provider
  const expiredUserRes = await admin.auth.admin.createUser({
    email: `stage2expired${stamp}@gmail.com`,
    password: "Test123456!",
    email_confirm: true,
    user_metadata: { role: "provider", full_name: "Expired Trial Pro" },
  });
  const expiredUserId = expiredUserRes.data?.user?.id || null;
  if (expiredUserId) createdUserIds.push(expiredUserId);

  const setupDefs = [
    {
      key: "near1",
      name: `Stage2 Near1 ${stamp}`,
      lat: 15.815, // ~1.7 km north
      lng: 81.2,
      skills: ["plumbing"],
      available: true,
      subscription_status: "active",
      service_radius_km: 10,
      price_per_visit: 450,
      trust_score: 90,
      rating: 4.9,
      avg_response_mins: 15,
    },
    {
      key: "near2",
      name: `Stage2 Near2 ${stamp}`,
      lat: 15.845, // ~5.0 km north
      lng: 81.2,
      skills: ["plumbing"],
      available: true,
      subscription_status: "active",
      service_radius_km: 15,
      price_per_visit: 550,
      trust_score: 75,
      rating: 4.5,
      avg_response_mins: 20,
    },
    {
      key: "unavailable",
      name: `Stage2 Unavailable ${stamp}`,
      lat: 15.805, // ~0.5 km
      lng: 81.2,
      skills: ["plumbing"],
      available: false,
      subscription_status: "active",
      service_radius_km: 10,
      price_per_visit: 400,
      trust_score: 85,
      rating: 4.7,
      avg_response_mins: 10,
    },
    {
      key: "outOfOwnRadius",
      name: `Stage2 SmallRadius ${stamp}`,
      lat: 15.835, // ~3.9 km, but own radius is 2 km
      lng: 81.2,
      skills: ["plumbing"],
      available: true,
      subscription_status: "active",
      service_radius_km: 2,
      price_per_visit: 400,
      trust_score: 80,
      rating: 4.6,
      avg_response_mins: 15,
    },
    {
      key: "unsubscribed",
      name: `Stage2 InactiveSub ${stamp}`,
      lat: 15.805,
      lng: 81.205,
      skills: ["plumbing"],
      available: true,
      subscription_status: "inactive",
      service_radius_km: 10,
      price_per_visit: 400,
      trust_score: 80,
      rating: 4.4,
      avg_response_mins: 15,
    },
    {
      key: "expiredTrial",
      name: `Stage2 ExpiredTrial ${stamp}`,
      user_id: expiredUserId,
      lat: 15.804, // ~0.4 km
      lng: 81.2,
      skills: ["plumbing"],
      available: true,
      subscription_status: "active",
      service_radius_km: 15,
      price_per_visit: 400,
      trust_score: 88,
      rating: 4.8,
      avg_response_mins: 12,
    },
    {
      key: "remote30km",
      name: `Stage2 Remote30km ${stamp}`,
      lat: 16.07, // ~30 km north of 15.8
      lng: 81.2,
      skills: ["plumbing"],
      available: true,
      subscription_status: "active",
      service_radius_km: 60,
      price_per_visit: 600,
      trust_score: 86,
      rating: 4.7,
      avg_response_mins: 25,
    },
  ];

  const inserted = {};
  let setupError = null;
  for (const def of setupDefs) {
    const { key, ...row } = def;
    const { data, error } = await admin
      .from("providers")
      .insert({ ...row, city_id: cityId, phone: "+91 90000 00200" })
      .select("id,name")
      .maybeSingle();
    if (error || !data?.id) {
      setupError = error || new Error(`Failed inserting ${key}`);
      break;
    }
    inserted[key] = data;
    createdProviderIds.push(data.id);
  }

  let expiredSubRow = null;
  let expiredSubError = null;
  if (inserted.expiredTrial?.id) {
    const subRes = await admin
      .from("subscriptions")
      .upsert(
        {
          provider_id: inserted.expiredTrial.id,
          plan: "monthly",
          status: "trialing",
          trial_ends_at: new Date(Date.now() - 86400000).toISOString(),
          current_period_end: null,
          amount: 2000,
        },
        { onConflict: "provider_id" }
      )
      .select("id,status,trial_ends_at")
      .maybeSingle();
    expiredSubRow = subRes.data;
    expiredSubError = subRes.error;
  }

  // Test a: Nearby API returns only in-radius, subscribed, available providers, sorted by distance
  const nearbyRes = await fetch(
    `${baseUrl}/api/providers/nearby?lat=${originLat}&lng=${originLng}&skill=plumbing&radius=10`
  );
  const nearbyData = await nearbyRes.json();
  const returnedIds = (nearbyData.providers || []).map((p) => p.id);
  const near1Idx = returnedIds.indexOf(inserted.near1?.id);
  const near2Idx = returnedIds.indexOf(inserted.near2?.id);

  const testAPass =
    !setupError &&
    Boolean(inserted.near1?.id) &&
    Boolean(inserted.near2?.id) &&
    nearbyRes.ok &&
    near1Idx !== -1 &&
    near2Idx !== -1 &&
    near1Idx < near2Idx &&
    !returnedIds.includes(inserted.unavailable?.id) &&
    !returnedIds.includes(inserted.outOfOwnRadius?.id) &&
    !returnedIds.includes(inserted.unsubscribed?.id) &&
    nearbyData.providers.every(
      (p) =>
        typeof p.distanceKm === "number" &&
        typeof p.etaMinutes === "number" &&
        typeof p.rating === "number" &&
        Boolean(p.trustBadge)
    );
  report(
    "a. Nearby API returns only in-radius, subscribed, available providers, sorted by distance",
    testAPass,
    `setupError=${JSON.stringify(setupError)} status=${nearbyRes.status} count=${nearbyData.providers?.length ?? 0} ids=${returnedIds.join(",")} sample=${JSON.stringify(nearbyData.providers?.[0] || null)}`
  );

  // Test c: Expired trial provider is not returned
  const testCPass =
    !setupError &&
    !expiredSubError &&
    Boolean(inserted.expiredTrial?.id) &&
    Boolean(expiredSubRow?.id) &&
    nearbyRes.ok &&
    !returnedIds.includes(inserted.expiredTrial.id);
  report(
    "c. A provider with an expired trial is not returned",
    testCPass,
    `expiredProviderId=${inserted.expiredTrial?.id || null} sub=${JSON.stringify(expiredSubRow)} subError=${JSON.stringify(expiredSubError)} included=${returnedIds.includes(inserted.expiredTrial?.id)}`
  );

  // Test b: Radius auto-expansion works for a remote location (~30km away from remote30km, or remote30km from 16.34)
  // Query from 16.34, 81.20 with radius=5 -> only remote30km (at 16.07, 81.20) is 30km away (so fails 5, 10, 25 and expands to 50 km!)
  const remoteRes = await fetch(
    `${baseUrl}/api/providers/nearby?lat=16.34&lng=81.20&skill=plumbing&radius=5`
  );
  const remoteData = await remoteRes.json();
  const remoteIds = (remoteData.providers || []).map((p) => p.id);
  const testBPass =
    !setupError &&
    Boolean(inserted.remote30km?.id) &&
    remoteRes.ok &&
    remoteData.expanded === true &&
    remoteData.usedRadius === 50 &&
    remoteIds.includes(inserted.remote30km.id) &&
    Boolean(remoteData.message);
  report(
    "b. Radius auto-expansion works for a remote location",
    testBPass,
    `status=${remoteRes.status} requested=${remoteData.requestedRadius} used=${remoteData.usedRadius} expanded=${remoteData.expanded} message=${JSON.stringify(remoteData.message)} remoteIncluded=${remoteIds.includes(inserted.remote30km?.id)}`
  );

  // Test d: Geocoding "Amalapuram" returns coordinates; repeated call is served from cache
  const geo1Res = await fetch(`${baseUrl}/api/geocode?q=Amalapuram`);
  const geo1Data = await geo1Res.json();
  const geo2Res = await fetch(`${baseUrl}/api/geocode?q=Amalapuram`);
  const geo2Data = await geo2Res.json();
  const testDPass =
    geo1Res.ok &&
    geo2Res.ok &&
    typeof geo1Data.lat === "number" &&
    typeof geo1Data.lng === "number" &&
    geo1Data.lat > 16 &&
    geo1Data.lat < 17.5 &&
    geo1Data.lng > 81 &&
    geo1Data.lng < 83 &&
    geo2Data.cached === true &&
    geo2Data.lat === geo1Data.lat &&
    geo2Data.lng === geo1Data.lng;
  report(
    "d. Geocoding 'Amalapuram' returns coordinates; repeated call is served from cache",
    testDPass,
    `first=${JSON.stringify(geo1Data)} second=${JSON.stringify(geo2Data)}`
  );

  // Test e: /prices lists 40+ items; filter and search work
  const [pricesHtmlRes, allCatRes, filteredCatRes, searchCatRes] =
    await Promise.all([
      fetch(`${baseUrl}/prices`),
      fetch(`${baseUrl}/api/catalog`),
      fetch(`${baseUrl}/api/catalog?category=plumbing`),
      fetch(`${baseUrl}/api/catalog?q=leaking%20tap`),
    ]);
  const pricesHtml = await pricesHtmlRes.text();
  const allCat = await allCatRes.json();
  const filteredCat = await filteredCatRes.json();
  const searchCat = await searchCatRes.json();

  const testEPass =
    pricesHtmlRes.ok &&
    allCatRes.ok &&
    Array.isArray(allCat.items) &&
    allCat.items.length >= 40 &&
    pricesHtml.includes("Leaking tap") &&
    pricesHtml.includes("AC gas refill") &&
    filteredCatRes.ok &&
    filteredCat.items.length > 0 &&
    filteredCat.items.every((item) => item.category_slug === "plumbing") &&
    searchCatRes.ok &&
    searchCat.items.some((item) => item.problem_name === "Leaking tap") &&
    !searchCat.items.some((item) => item.problem_name === "Cook per day");

  report(
    "e. /prices lists 40+ items; filter and search work",
    testEPass,
    `pricesStatus=${pricesHtmlRes.status} totalItems=${allCat.items?.length ?? 0} plumbingCount=${filteredCat.items?.length ?? 0} searchCount=${searchCat.items?.length ?? 0} error=${JSON.stringify(allCat.error || null)}`
  );

  // Test f: Chip click / prefill + diagnose saves lat/lng & job page shows AI vs Price Guide side-by-side
  const newPageRes = await fetch(`${baseUrl}/customer/new`);
  const newPageHtml = await newPageRes.text();
  const diagRes = await fetch(`${baseUrl}/api/agent/diagnose`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      description: "Leaking tap at my home",
      cityName: "Amalapuram",
      lat: 16.5787,
      lng: 82.0064,
    }),
  });
  const diagData = await diagRes.json();
  if (diagData?.jobId) createdJobIds.push(diagData.jobId);

  let savedJob = null;
  let jobPageHtml = "";
  if (diagData?.jobId) {
    const jobRes = await admin
      .from("jobs")
      .select("id,lat,lng")
      .eq("id", diagData.jobId)
      .maybeSingle();
    savedJob = jobRes.data;
    const jobPageRes = await fetch(`${baseUrl}/customer/jobs/${diagData.jobId}`);
    jobPageHtml = await jobPageRes.text();
  }

  // Note: /customer/new redirects to /login without a cookie; verify with an authenticated customer session too!
  const custCreated = await admin.auth.admin.createUser({
    email: `stage2cust${stamp}@gmail.com`,
    password: "Test123456!",
    email_confirm: true,
    user_metadata: { role: "customer", full_name: "Stage2 Customer" },
  });
  if (custCreated.data?.user?.id) createdUserIds.push(custCreated.data.user.id);
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: `stage2cust${stamp}@gmail.com`,
      password: "Test123456!",
    }),
  });
  const setCookie = loginRes.headers.get("set-cookie") || "";
  const tokenMatch = setCookie.match(/zerocut_access=([^;]+)/);
  const custToken = tokenMatch ? tokenMatch[1] : null;
  const authedNewRes = custToken
    ? await fetch(`${baseUrl}/customer/new?problem=Leaking%20tap`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${custToken}` },
      })
    : null;
  const authedNewHtml = authedNewRes?.ok ? await authedNewRes.text() : "";
  const authedJobRes =
    custToken && diagData?.jobId
      ? await fetch(`${baseUrl}/customer/jobs/${diagData.jobId}`, {
          redirect: "manual",
          headers: { cookie: `zerocut_access=${custToken}` },
        })
      : null;
  const authedJobHtml = authedJobRes?.ok ? await authedJobRes.text() : "";

  const testFPass =
    Boolean(authedNewRes?.ok) &&
    authedNewHtml.includes("Common problems and typical cost") &&
    authedNewHtml.includes("Final price is confirmed by the provider") &&
    authedNewHtml.includes("Leaking tap at my home") &&
    diagRes.ok &&
    savedJob?.lat === 16.5787 &&
    savedJob?.lng === 82.0064 &&
    Boolean(authedJobRes?.ok) &&
    authedJobHtml.includes("Estimated by AI") &&
    authedJobHtml.includes("Typical range from our price guide");

  report(
    "f. Chip prefill & range shown; lat/lng saved; AI vs Price Guide shown",
    testFPass,
    `authedNewStatus=${authedNewRes?.status ?? null} redirectLocation=${authedNewRes?.headers.get("location") || null} diagStatus=${diagRes.status} diagError=${JSON.stringify(diagData?.details || diagData?.error || null)} savedLatLng=${JSON.stringify(savedJob)} authedJobStatus=${authedJobRes?.status ?? null}`
  );
} finally {
  if (createdJobIds.length > 0) {
    await admin.from("jobs").delete().in("id", createdJobIds);
  }
  if (createdProviderIds.length > 0) {
    await admin.from("subscriptions").delete().in("provider_id", createdProviderIds);
    await admin.from("providers").delete().in("id", createdProviderIds);
  }
  if (createdUserIds.length > 0) {
    await admin.from("profiles").delete().in("id", createdUserIds);
    for (const uid of createdUserIds) {
      await admin.auth.admin.deleteUser(uid);
    }
  }
  console.log(
    `CLEANUP | deletedProviders=${createdProviderIds.length} deletedUsers=${createdUserIds.length} deletedJobs=${createdJobIds.length}`
  );
}

if (failures > 0) {
  console.log(`PRODUCTION_STAGE2_FAIL_COUNT=${failures}`);
  process.exit(1);
}
console.log("PRODUCTION_STAGE2_ALL_PASS");
