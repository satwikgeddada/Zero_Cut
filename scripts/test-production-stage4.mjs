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

async function jsonReq(method, path, body, accessToken) {
  const headers = { "content-type": "application/json" };
  if (accessToken) headers.cookie = `zerocut_access=${accessToken}`;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

function getAccessToken(setCookie) {
  if (!setCookie) return null;
  const match = setCookie.match(/zerocut_access=([^;]+)/);
  return match ? match[1] : null;
}

const stamp = Date.now();
const customerEmail = `stage4cust${stamp}@gmail.com`;
const providerEmail = `stage4prov${stamp}@gmail.com`;
const password = "Test123456!";

const createdUserIds = [];
const createdProviderIds = [];
const createdJobIds = [];

try {
  // 1. Signup/create customer + provider + login sessions
  const [custCreated, provCreated] = await Promise.all([
    admin.auth.admin.createUser({
      email: customerEmail,
      password,
      email_confirm: true,
      user_metadata: { role: "customer", full_name: "Stage4 Customer" },
    }),
    admin.auth.admin.createUser({
      email: providerEmail,
      password,
      email_confirm: true,
      user_metadata: { role: "provider", full_name: "Stage4 Provider" },
    }),
  ]);
  const customerUser = custCreated.data?.user || null;
  const providerUser = provCreated.data?.user || null;
  if (customerUser?.id) createdUserIds.push(customerUser.id);
  if (providerUser?.id) createdUserIds.push(providerUser.id);

  let customerAccess = null;
  let providerAccess = null;
  let custLoginData = null;
  let provLoginData = null;

  if (customerUser?.id && providerUser?.id) {
    const [custLoginRes, provLoginRes] = await Promise.all([
      jsonReq("POST", "/api/auth/login", { email: customerEmail, password }),
      jsonReq("POST", "/api/auth/login", { email: providerEmail, password }),
    ]);
    custLoginData = await custLoginRes.json();
    provLoginData = await provLoginRes.json();
    customerAccess = getAccessToken(custLoginRes.headers.get("set-cookie"));
    providerAccess = getAccessToken(provLoginRes.headers.get("set-cookie"));
  }
  report(
    "1. Customer & provider accounts and sessions ready",
    Boolean(customerUser?.id) &&
      Boolean(providerUser?.id) &&
      custLoginData?.role === "customer" &&
      provLoginData?.role === "provider" &&
      Boolean(customerAccess) &&
      Boolean(providerAccess),
    `custRole=${custLoginData?.role || null} provRole=${provLoginData?.role || null}`
  );

  // 2. Provider onboarding + 3. Trial active
  const onboardRes = providerAccess
    ? await jsonReq(
        "POST",
        "/api/provider/onboarding",
        {
          name: `Stage4 AC & Plumbing ${stamp}`,
          phone: "+91 90000 00400",
          cityName: "Amalapuram",
          skills: ["plumbing", "ac-repair"],
          lat: 16.5787,
          lng: 82.0064,
          serviceRadiusKm: 20,
          pricePerVisit: 600,
        },
        providerAccess
      )
    : null;
  const onboardData = onboardRes ? await onboardRes.json() : null;
  const providerId = onboardData?.providerId || null;
  if (providerId) createdProviderIds.push(providerId);

  let trialSub = null;
  if (providerId) {
    // Seed initial trust score so follow-up "No" drop can be measured clearly
    await admin
      .from("providers")
      .update({ trust_score: 88, rating: 4.7, avg_response_mins: 15, repeat_customer_pct: 70 })
      .eq("id", providerId);
    const { data } = await admin
      .from("subscriptions")
      .select("status,trial_ends_at,amount")
      .eq("provider_id", providerId)
      .maybeSingle();
    trialSub = data;
  }
  report(
    "2. Provider onboarding & trial subscription active",
    Boolean(onboardRes?.ok) &&
      Boolean(providerId) &&
      trialSub?.status === "trialing" &&
      Boolean(trialSub?.trial_ends_at),
    `onboardStatus=${onboardRes?.status ?? null} providerId=${providerId} sub=${JSON.stringify(trialSub)}`
  );

  // 4. Customer dashboard + geocode city + catalog + diagnosis
  const [custDashRes, geoRes, catalogRes] = await Promise.all([
    customerAccess
      ? fetch(`${baseUrl}/customer`, {
          redirect: "manual",
          headers: { cookie: `zerocut_access=${customerAccess}` },
        })
      : Promise.resolve(null),
    fetch(`${baseUrl}/api/geocode?q=Amalapuram`),
    fetch(`${baseUrl}/api/catalog`),
  ]);
  const geoData = await geoRes.json();
  const catalogData = await catalogRes.json();
  const custDashHtml = custDashRes?.ok ? await custDashRes.text() : "";

  const diagRes = await jsonReq(
    "POST",
    "/api/agent/diagnose",
    {
      description: "AC service and leaking tap in bathroom",
      cityName: "Amalapuram",
      lat: geoData?.lat ?? 16.5787,
      lng: geoData?.lng ?? 82.0064,
    },
    customerAccess
  );
  const diagData = await diagRes.json();
  const jobId = diagData?.jobId || null;
  if (jobId) createdJobIds.push(jobId);

  report(
    "3. Customer dashboard, geocode, catalog & diagnosis",
    Boolean(custDashRes?.ok) &&
      custDashHtml.includes("Money saved vs 25% platform") &&
      geoRes.ok &&
      catalogRes.ok &&
      (catalogData.items?.length ?? 0) >= 40 &&
      diagRes.ok &&
      Boolean(jobId),
    `custDash=${custDashRes?.status ?? null} geoOk=${geoRes.ok} catalog=${catalogData.items?.length ?? 0} jobId=${jobId}`
  );

  // 5. DIY or pro -> matched & 6. Nearby map providers include onboarded provider
  let matchedOk = false;
  if (jobId) {
    const mRes = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "matched",
    });
    matchedOk = mRes.ok;
  }
  const nearbyRes = await fetch(
    `${baseUrl}/api/providers/nearby?lat=16.5787&lng=82.0064&skill=plumbing&radius=15`
  );
  const nearbyData = await nearbyRes.json();
  const onboardedInNearby = Boolean(
    providerId &&
      (nearbyData.providers || []).some((p) => p.id === providerId)
  );
  report(
    "4. DIY or pro transition & nearby map providers include trial provider",
    matchedOk && nearbyRes.ok && onboardedInNearby,
    `matchedOk=${matchedOk} nearbyStatus=${nearbyRes.status} onboardedInNearby=${onboardedInNearby}`
  );

  // 7. Book -> 8. Accept -> On the way -> In progress -> Complete (1450)
  let flowStates = [];
  if (jobId && providerId) {
    const r1 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "requested",
      providerId,
      bookedSlot: "Tomorrow, 10:00 AM – 12:00 PM",
      bookedAddress: "Amalapuram Main Road",
    });
    if (r1.ok) flowStates.push("requested");
    const r2 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "accepted",
    });
    if (r2.ok) flowStates.push("accepted");
    const r3 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "on_the_way",
    });
    if (r3.ok) flowStates.push("on_the_way");
    const r4 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "in_progress",
    });
    if (r4.ok) flowStates.push("in_progress");
    const r5 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "completed",
      finalAmount: 1450,
    });
    if (r5.ok) flowStates.push("completed");
  }
  report(
    "5. Booking through accept > on_the_way > in_progress > completed",
    flowStates.join(">") ===
      "requested>accepted>on_the_way>in_progress>completed",
    `states=${flowStates.join(">")}`
  );

  // 9. Earnings change on provider dashboard
  let dashData = null;
  if (providerId) {
    const dashRes = await fetch(
      `${baseUrl}/api/providers/${providerId}/dashboard`
    );
    dashData = await dashRes.json();
  }
  report(
    "6. Provider earnings update after completion",
    Boolean(providerId) &&
      (dashData?.earnings?.totalEarned ?? 0) >= 1450 &&
      (dashData?.earnings?.thisMonthEarned ?? 0) >= 1450,
    `totalEarned=${dashData?.earnings?.totalEarned ?? null} thisMonth=${dashData?.earnings?.thisMonthEarned ?? null}`
  );

  // 10. Follow-up "No" -> trust score drops + 11. Maintenance reminder exists
  let simRes = null;
  let simData = null;
  let reminderExists = false;
  if (jobId && providerId) {
    const { data: beforeProv } = await admin
      .from("providers")
      .select("trust_score")
      .eq("id", providerId)
      .maybeSingle();

    simRes = await jsonReq("POST", "/api/followups/simulate", {
      jobId,
      response: "no",
    });
    simData = await simRes.json();

    const { data: reminders } = await admin
      .from("maintenance_reminders")
      .select("id,service,provider_id")
      .eq("provider_id", providerId);
    reminderExists = (reminders || []).length > 0;

    report(
      "7. Follow-up 'No' drops trust score & maintenance reminder created",
      Boolean(simRes?.ok) &&
        simData?.flagged === true &&
        typeof simData?.trustScore === "number" &&
        typeof beforeProv?.trust_score === "number" &&
        simData.trustScore < beforeProv.trust_score &&
        reminderExists,
      `beforeTrust=${beforeProv?.trust_score ?? null} afterTrust=${simData?.trustScore ?? null} flagged=${simData?.flagged ?? null} reminderExists=${reminderExists}`
    );
  } else {
    report(
      "7. Follow-up 'No' drops trust score & maintenance reminder created",
      false,
      "Missing jobId or providerId"
    );
  }

  // 12. Subscription expiry blocks matching
  let blockedFromNearby = false;
  let blockedFromMatch = false;
  if (providerId) {
    await admin
      .from("subscriptions")
      .update({
        status: "trialing",
        trial_ends_at: new Date(Date.now() - 86400000).toISOString(),
      })
      .eq("provider_id", providerId);

    const [expNearbyRes, expMatchRes] = await Promise.all([
      fetch(
        `${baseUrl}/api/providers/nearby?lat=16.5787&lng=82.0064&skill=plumbing&radius=15`
      ),
      jsonReq("POST", "/api/agent/match", {
        issues: [{ skill: "plumbing", price_min: 500, price_max: 1000 }],
        lat: 16.5787,
        lng: 82.0064,
        cityName: "Amalapuram",
      }),
    ]);
    const expNearbyData = await expNearbyRes.json();
    const expMatchData = await expMatchRes.json();
    blockedFromNearby =
      expNearbyRes.ok &&
      !(expNearbyData.providers || []).some((p) => p.id === providerId);
    blockedFromMatch =
      expMatchRes.ok &&
      !(expMatchData.providers || []).some((p) => p.id === providerId);
  }
  report(
    "8. Expired subscription blocks matching & nearby map",
    Boolean(providerId) && blockedFromNearby && blockedFromMatch,
    `blockedFromNearby=${blockedFromNearby} blockedFromMatch=${blockedFromMatch}`
  );

  // 13. Landing page + /demo reset
  const [homeRes, resetRes] = await Promise.all([
    fetch(`${baseUrl}/`),
    jsonReq("POST", "/api/demo/reset", {
      scenario: true,
      ...(env.DEMO_ADMIN_KEY ? { key: env.DEMO_ADMIN_KEY } : {}),
    }),
  ]);
  const homeHtml = await homeRes.text();
  const resetData = await resetRes.json();
  report(
    "9. Landing page & demo reset seed demo accounts + scenario",
    homeRes.ok &&
      homeHtml.includes("How it works") &&
      homeHtml.includes("First month free for providers") &&
      homeHtml.includes("/prices") &&
      homeHtml.includes("/roadmap") &&
      resetRes.ok &&
      resetData?.reset === true &&
      Boolean(resetData?.scenarioJobId),
    `homeStatus=${homeRes.status} resetStatus=${resetRes.status} scenarioJobId=${resetData?.scenarioJobId || null} err=${JSON.stringify(resetData?.details || resetData?.error || null)}`
  );
} finally {
  if (createdJobIds.length > 0) {
    await admin.from("agent_events").delete().in("job_id", createdJobIds);
    await admin.from("job_requests").delete().in("job_id", createdJobIds);
    await admin.from("followups").delete().in("job_id", createdJobIds);
    await admin.from("jobs").delete().in("id", createdJobIds);
  }
  if (createdProviderIds.length > 0) {
    await admin
      .from("maintenance_reminders")
      .delete()
      .in("provider_id", createdProviderIds);
    await admin
      .from("subscriptions")
      .delete()
      .in("provider_id", createdProviderIds);
    await admin.from("providers").delete().in("id", createdProviderIds);
  }
  if (createdUserIds.length > 0) {
    await admin.from("profiles").delete().in("id", createdUserIds);
    for (const uid of createdUserIds) {
      await admin.auth.admin.deleteUser(uid);
    }
  }
  console.log(
    `CLEANUP | deletedUsers=${createdUserIds.length} deletedProviders=${createdProviderIds.length} deletedJobs=${createdJobIds.length}`
  );
}

if (failures > 0) {
  console.log(`PRODUCTION_STAGE4_FAIL_COUNT=${failures}`);
  process.exit(1);
}
console.log("PRODUCTION_STAGE4_ALL_PASS");
