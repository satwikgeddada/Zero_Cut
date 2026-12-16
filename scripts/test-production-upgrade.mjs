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

const createdJobIds = [];
const createdProviderIds = [];
const createdUserIds = [];

try {
  // g. Demo Load & Reset work (plus optional DEMO_ADMIN_KEY check)
  let keyGuardPass = true;
  let keyGuardNote = "DEMO_ADMIN_KEY not configured";
  if (env.DEMO_ADMIN_KEY) {
    const unauthRes = await jsonReq("POST", "/api/demo/reset", {
      scenario: false,
      key: "wrong-key-check",
    });
    keyGuardPass = unauthRes.status === 401;
    keyGuardNote = `wrongKeyStatus=${unauthRes.status}`;
  }

  const resetRes = await jsonReq("POST", "/api/demo/reset", {
    scenario: false,
    ...(env.DEMO_ADMIN_KEY ? { key: env.DEMO_ADMIN_KEY } : {}),
  });
  const resetData = await resetRes.json();

  const loadRes = await jsonReq("POST", "/api/demo/reset", {
    scenario: true,
    ...(env.DEMO_ADMIN_KEY ? { key: env.DEMO_ADMIN_KEY } : {}),
  });
  const loadData = await loadRes.json();

  report(
    "g. Demo load and reset work",
    keyGuardPass &&
      resetRes.ok &&
      resetData?.reset === true &&
      loadRes.ok &&
      loadData?.reset === true &&
      Boolean(loadData?.scenarioJobId),
    `${keyGuardNote}; resetStatus=${resetRes.status}; loadStatus=${loadRes.status}; scenarioJobId=${loadData?.scenarioJobId || null}; err=${JSON.stringify(loadData?.details || loadData?.error || resetData?.details || resetData?.error || null)}`
  );

  // a. Provider logs in and sees all 9 sections with demo data (non-empty)
  const provLoginRes = await jsonReq("POST", "/api/auth/login", {
    email: loadData?.demoAccounts?.provider?.email || "demo.provider@zerocut.in",
    password: loadData?.demoAccounts?.provider?.password || "DemoPass123!",
  });
  const provLoginData = await provLoginRes.json();
  const provToken = getAccessToken(provLoginRes.headers.get("set-cookie"));

  const { data: demoProv, error: demoProvErr } = await admin
    .from("providers")
    .select("id, name, bio, experience_years, photo_url")
    .eq("name", "Varun MultiFix")
    .maybeSingle();

  let dashData = null;
  let provPageHtml = "";
  let provPageStatus = 0;

  if (demoProv?.id && provToken) {
    const [dRes, pRes] = await Promise.all([
      fetch(`${baseUrl}/api/providers/${demoProv.id}/dashboard`, {
        headers: { cookie: `zerocut_access=${provToken}` },
      }),
      fetch(`${baseUrl}/provider`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${provToken}` },
      }),
    ]);
    dashData = await dRes.json();
    provPageStatus = pRes.status;
    provPageHtml = pRes.ok ? await pRes.text() : "";
  }

  const nonEmptySections = Boolean(
    dashData?.provider?.id &&
      dashData?.provider?.bio &&
      (dashData?.provider?.experience_years ?? 0) > 0 &&
      (dashData?.allCategories?.length ?? 0) >= 10 &&
      (dashData?.providerSkills?.length ?? 0) >= 2 &&
      (dashData?.incomingJobs?.length ?? 0) >= 1 &&
      (dashData?.requestHistory?.length ?? 0) >= 1 &&
      (dashData?.activeJobs?.length ?? 0) >= 1 &&
      (dashData?.earnings?.monthly?.length ?? 0) === 6 &&
      (dashData?.earnings?.totalEarned ?? 0) > 0 &&
      (dashData?.recentRatings?.length ?? 0) >= 10 &&
      dashData?.trustBreakdown &&
      dashData?.subscription?.status &&
      (dashData?.reminders?.length ?? 0) >= 1 &&
      provPageStatus === 200 &&
      provPageHtml.includes("Overview") &&
      provPageHtml.includes("Ratings &amp; Trust")
  );

  report(
    "a. Provider logs in and sees all 9 sections with non-empty demo data",
    !demoProvErr && provLoginData?.role === "provider" && Boolean(provToken) && nonEmptySections,
    `provErr=${JSON.stringify(demoProvErr)} pageStatus=${provPageStatus} bio=${Boolean(dashData?.provider?.bio)} exp=${dashData?.provider?.experience_years ?? 0} skills=${dashData?.providerSkills?.length ?? 0} incoming=${dashData?.incomingJobs?.length ?? 0} history=${dashData?.requestHistory?.length ?? 0} active=${dashData?.activeJobs?.length ?? 0} ratings=${dashData?.recentRatings?.length ?? 0} earnings=${dashData?.earnings?.totalEarned ?? 0} reminders=${dashData?.reminders?.length ?? 0} sub=${dashData?.subscription?.status || null}`
  );

  // b. Editing profile, skills (2+) and location saves and shows on customer side
  const stamp = Date.now();
  const provEmailB = `upprov${stamp}@gmail.com`;
  const custEmailB = `upcust${stamp}@gmail.com`;
  const [provUserB, custUserB] = await Promise.all([
    admin.auth.admin.createUser({
      email: provEmailB,
      password: "Test123456!",
      email_confirm: true,
      user_metadata: { role: "provider", full_name: "Custom Dashboard Pro" },
    }),
    admin.auth.admin.createUser({
      email: custEmailB,
      password: "Test123456!",
      email_confirm: true,
      user_metadata: { role: "customer", full_name: "Upgrade Customer" },
    }),
  ]);
  if (provUserB.data?.user?.id) createdUserIds.push(provUserB.data.user.id);
  if (custUserB.data?.user?.id) createdUserIds.push(custUserB.data.user.id);

  const [loginBRes, custLoginRes] = await Promise.all([
    jsonReq("POST", "/api/auth/login", { email: provEmailB, password: "Test123456!" }),
    jsonReq("POST", "/api/auth/login", { email: custEmailB, password: "Test123456!" }),
  ]);
  const tokenB = getAccessToken(loginBRes.headers.get("set-cookie"));
  const custToken = getAccessToken(custLoginRes.headers.get("set-cookie"));

  const onboardBRes = await jsonReq(
    "POST",
    "/api/provider/onboarding",
    {
      name: `Rajesh Upgrade Pro ${stamp}`,
      phone: "+91 98480 99887",
      cityName: "Kakinada",
      skills: ["plumbing"],
      lat: 16.9891,
      lng: 82.2475,
      serviceRadiusKm: 15,
      pricePerVisit: 450,
    },
    tokenB
  );
  const onboardBData = await onboardBRes.json();
  const customProvId = onboardBData?.providerId || null;
  if (customProvId) createdProviderIds.push(customProvId);

  const editedBio = `Kakinada specialist verified ${stamp}`;
  let profilePatchOk = false;
  let skillsPutOk = false;
  let reflectedOnNearby = false;
  let patchDetail = null;

  if (customProvId && tokenB) {
    const patchRes = await jsonReq(
      "PATCH",
      `/api/providers/${customProvId}/profile`,
      {
        bio: editedBio,
        experienceYears: 11,
        serviceRadiusKm: 25,
        pricePerVisit: 625,
        available: true,
        lat: 16.5787,
        lng: 82.0064,
        photoUrl: "https://api.dicebear.com/8.x/initials/svg?seed=RU",
      },
      tokenB
    );
    const patchJson = await patchRes.json();
    profilePatchOk = patchRes.ok && patchJson?.provider?.bio === editedBio;
    patchDetail = patchJson?.details || patchJson?.error || null;

    const { data: catList } = await admin
      .from("categories")
      .select("id, slug")
      .in("slug", ["plumbing", "electrical"]);
    const skillPayload = (catList || []).map((c, idx) => ({
      categoryId: c.id,
      pricePerVisit: 600 + idx * 150,
    }));

    const putRes = await jsonReq(
      "PUT",
      `/api/providers/${customProvId}/skills`,
      { skills: skillPayload },
      tokenB
    );
    const putJson = await putRes.json();
    skillsPutOk = putRes.ok && (putJson?.skills?.length ?? 0) >= 2;

    const nearRes = await fetch(
      `${baseUrl}/api/providers/nearby?lat=16.5787&lng=82.0064&skill=electrical&radius=10`
    );
    const nearJson = await nearRes.json();
    const matched = (nearJson?.providers || []).find((p) => p.id === customProvId);
    reflectedOnNearby = Boolean(
      matched &&
        matched.bio === editedBio &&
        matched.experienceYears === 11 &&
        Array.isArray(matched.skills) &&
        matched.skills.includes("electrical") &&
        matched.skills.includes("plumbing")
    );
  }

  report(
    "b. Editing profile, skills (2+) & location reflects on customer nearby API",
    profilePatchOk && skillsPutOk && reflectedOnNearby,
    `provId=${customProvId} profilePatchOk=${profilePatchOk} skillsPutOk=${skillsPutOk} reflected=${reflectedOnNearby} err=${JSON.stringify(patchDetail)}`
  );

  // c. Amalapuram vs Mumbai nearby providers; offline & expired trial hidden
  let hiddenProviderId = null;
  let expiredProvId = null;
  if (customProvId && tokenB) {
    await jsonReq(
      "PATCH",
      `/api/providers/${customProvId}/profile`,
      { available: false },
      tokenB
    );
    hiddenProviderId = customProvId;
  }

  const { data: amalCity } = await admin
    .from("cities")
    .select("id")
    .ilike("name", "Amalapuram")
    .limit(1)
    .maybeSingle();
  if (amalCity?.id) {
    const { data: expProv } = await admin
      .from("providers")
      .insert({
        name: `Expired Trial Pro ${stamp}`,
        city_id: amalCity.id,
        skills: ["plumbing"],
        phone: "+91 90000 11223",
        lat: 16.579,
        lng: 82.006,
        available: true,
        subscription_status: "trialing",
        service_radius_km: 20,
      })
      .select("id")
      .maybeSingle();
    if (expProv?.id) {
      expiredProvId = expProv.id;
      createdProviderIds.push(expiredProvId);
      await admin.from("subscriptions").insert({
        provider_id: expiredProvId,
        plan: "trial",
        status: "trialing",
        trial_ends_at: new Date(Date.now() - 2 * 86400000).toISOString(),
        amount: 2000,
      });
    }
  }

  const [amalRes, mumRes] = await Promise.all([
    fetch(`${baseUrl}/api/providers/nearby?lat=16.5787&lng=82.0064&radius=15`),
    fetch(`${baseUrl}/api/providers/nearby?lat=19.0760&lng=72.8777&radius=15`),
  ]);
  const [amalJson, mumJson] = await Promise.all([amalRes.json(), mumRes.json()]);
  const amalNames = (amalJson?.providers || []).map((p) => p.name);
  const mumNames = (mumJson?.providers || []).map((p) => p.name);
  const hasDashboardInfo = (amalJson?.providers || []).some(
    (p) => Boolean(p.bio) && (p.experienceYears ?? 0) > 0 && Array.isArray(p.skills)
  );
  const hiddenExcluded = hiddenProviderId
    ? !(amalJson?.providers || []).some((p) => p.id === hiddenProviderId)
    : false;
  const expiredExcluded = expiredProvId
    ? !(amalJson?.providers || []).some((p) => p.id === expiredProvId)
    : false;

  report(
    "c. Amalapuram vs Mumbai providers differ, include dashboard info, hide offline & expired trial",
    amalRes.ok &&
      mumRes.ok &&
      amalNames.length > 0 &&
      mumNames.length > 0 &&
      !amalNames.some((n) => mumNames.includes(n)) &&
      hasDashboardInfo &&
      hiddenExcluded &&
      expiredExcluded,
    `amalCount=${amalNames.length} (${amalNames.slice(0, 3).join(", ")}) mumCount=${mumNames.length} (${mumNames.slice(0, 3).join(", ")}) hasInfo=${hasDashboardInfo} offlineHidden=${hiddenExcluded} expiredHidden=${expiredExcluded}`
  );

  // d. Accept and Decline work; decline offers next provider with declineReason
  const diagRes = await jsonReq(
    "POST",
    "/api/agent/diagnose",
    {
      description: "Bathroom tap leaking in Amalapuram",
      cityName: "Amalapuram",
    },
    custToken
  );
  const diagData = await diagRes.json();
  const declineJobId = diagData?.jobId || null;
  if (declineJobId) createdJobIds.push(declineJobId);

  const matchRes = declineJobId
    ? await jsonReq("POST", "/api/agent/match", { jobId: declineJobId, radius: 25 })
    : null;
  const matchData = matchRes ? await matchRes.json() : null;
  const firstProv = matchData?.topProviders?.[0]?.id || null;
  const secondProv = matchData?.topProviders?.[1]?.id || null;

  let declineReassigned = false;
  let declineReasonSaved = false;
  let acceptWorked = false;

  if (declineJobId && firstProv && secondProv) {
    await jsonReq(
      "PATCH",
      `/api/jobs/${declineJobId}/status`,
      { status: "requested", providerId: firstProv },
      custToken
    );
    const decRes = await jsonReq("PATCH", `/api/jobs/${declineJobId}/status`, {
      status: "declined",
      declineReason: "Busy at another site",
    });
    const decData = await decRes.json();

    const { data: reqRows } = await admin
      .from("job_requests")
      .select("provider_id, status, decline_reason")
      .eq("job_id", declineJobId);

    declineReasonSaved = (reqRows || []).some(
      (r) =>
        r.provider_id === firstProv &&
        r.status === "declined" &&
        r.decline_reason === "Busy at another site"
    );
    declineReassigned = Boolean(decData?.reassignedTo?.id && decData.reassignedTo.id !== firstProv);

    const accRes = await jsonReq("PATCH", `/api/jobs/${declineJobId}/status`, {
      status: "accepted",
    });
    const accData = await accRes.json();
    acceptWorked = accRes.ok && accData?.job?.status === "accepted";
  }

  report(
    "d. Accept and Decline work; decline records reason & offers next provider",
    declineReasonSaved && declineReassigned && acceptWorked,
    `jobId=${declineJobId} reasonSaved=${declineReasonSaved} reassigned=${declineReassigned} acceptWorked=${acceptWorked}`
  );

  // e. Trust badges Gold/Silver/New show; breakdown adds up
  const { data: trustProvs } = await admin
    .from("providers")
    .select("id, name, trust_score")
    .in("name", ["Konaseema Fixers", "Godavari CoolTech", "Amalapuram Home Care"]);

  const trustResults = [];
  for (const tp of trustProvs || []) {
    const r = await fetch(`${baseUrl}/api/providers/${tp.id}/dashboard`);
    const j = await r.json();
    const b = j?.trustBreakdown;
    const sum = b
      ? Math.round(
          (b.ratingContribution || 0) +
            (b.responseContribution || 0) +
            (b.repeatContribution || 0) +
            (b.followupContribution || 0)
        )
      : -1;
    trustResults.push({
      name: tp.name,
      badge: j?.provider?.trustBadge,
      score: tp.trust_score,
      sum,
      reviews: j?.recentRatings?.length ?? 0,
    });
  }
  const tierSet = new Set(trustResults.map((x) => x.badge));
  const breakdownSums =
    trustResults.length === 3 &&
    trustResults.every((x) => x.reviews >= 10 && Math.abs(x.score - x.sum) <= 1);

  report(
    "e. Trust badges Gold/Silver/New show; 10+ reviews; breakdown sums correctly",
    tierSet.has("Gold") && tierSet.has("Silver") && tierSet.has("New") && breakdownSums,
    JSON.stringify(trustResults)
  );

  // f. /prices has 60+ items, search & filter work in both views, chip prefills form
  const [pubPricesRes, provPricesRes, catAllRes, catSearchRes, catFilterRes, chipRes] =
    await Promise.all([
      fetch(`${baseUrl}/prices`),
      fetch(`${baseUrl}/prices?view=provider`),
      fetch(`${baseUrl}/api/catalog`),
      fetch(`${baseUrl}/api/catalog?q=gas%20refill`),
      fetch(`${baseUrl}/api/catalog?category=electrical`),
      fetch(`${baseUrl}/customer/new?problem=Leaking%20tap`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${custToken}` },
      }),
    ]);

  const [pubHtml, provHtml, catAll, catSearch, catFilter, chipHtml] = await Promise.all([
    pubPricesRes.text(),
    provPricesRes.text(),
    catAllRes.json(),
    catSearchRes.json(),
    catFilterRes.json(),
    chipRes.text(),
  ]);

  report(
    "f. /prices has 60+ items, customer & provider views work, search/filter/chip work",
    (catAll?.items?.length ?? 0) >= 60 &&
      pubPricesRes.ok &&
      pubHtml.includes("AC gas refill") &&
      provPricesRes.ok &&
      provHtml.includes("Suggested quote") &&
      (catSearch?.items || []).some((i) => i.problem_name === "AC gas refill") &&
      (catFilter?.items?.length ?? 0) >= 5 &&
      catFilter.items.every((i) => i.category_slug === "electrical") &&
      chipRes.ok &&
      chipHtml.includes("Leaking tap at my home"),
    `catalogCount=${catAll?.items?.length ?? 0} providerSuggestedQuote=${provHtml.includes("Suggested quote")} searchMatches=${catSearch?.items?.length ?? 0} electricalCount=${catFilter?.items?.length ?? 0} chipStatus=${chipRes.status} hasCustTok=${Boolean(custToken)} chipOk=${chipHtml.includes("Leaking tap at my home")}`
  );
} finally {
  for (const jobId of createdJobIds) {
    await admin.from("agent_events").delete().eq("job_id", jobId);
    await admin.from("job_requests").delete().eq("job_id", jobId);
    await admin.from("followups").delete().eq("job_id", jobId);
    await admin.from("job_issues").delete().eq("job_id", jobId);
    await admin.from("jobs").delete().eq("id", jobId);
  }
  for (const pid of createdProviderIds) {
    await admin.from("provider_skills").delete().eq("provider_id", pid);
    await admin.from("subscriptions").delete().eq("provider_id", pid);
    await admin.from("providers").delete().eq("id", pid);
  }
  for (const uid of createdUserIds) {
    await admin.from("profiles").delete().eq("id", uid);
    await admin.auth.admin.deleteUser(uid);
  }
}

console.log(`\nSummary: ${failures === 0 ? "ALL PASSED" : `${failures} FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
