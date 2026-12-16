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

const createdJobIds = [];
const createdProviderIds = [];
const createdUserIds = [];

try {
  // f. Demo load and reset work
  const loadRes = await jsonReq("POST", "/api/demo/reset", {
    scenario: true,
    ...(env.DEMO_ADMIN_KEY ? { key: env.DEMO_ADMIN_KEY } : {}),
  });
  const loadData = await loadRes.json();

  const resetRes = await jsonReq("POST", "/api/demo/reset", {
    scenario: false,
    ...(env.DEMO_ADMIN_KEY ? { key: env.DEMO_ADMIN_KEY } : {}),
  });
  const resetData = await resetRes.json();

  report(
    "f. Demo load and reset work",
    loadRes.ok &&
      loadData?.reset === true &&
      Boolean(loadData?.scenarioJobId) &&
      resetRes.ok &&
      resetData?.reset === true,
    `loadStatus=${loadRes.status} scenarioJobId=${loadData?.scenarioJobId || null} resetStatus=${resetRes.status} err=${JSON.stringify(loadData?.details || loadData?.error || resetData?.details || resetData?.error || null)}`
  );

  // a. /prices lists 40+ items, search and filter work, chip click / prefill works
  const [pricesRes, allCatRes, catFilterRes, searchRes] = await Promise.all([
    fetch(`${baseUrl}/prices`),
    fetch(`${baseUrl}/api/catalog`),
    fetch(`${baseUrl}/api/catalog?category=plumbing`),
    fetch(`${baseUrl}/api/catalog?q=leaking%20tap`),
  ]);
  const pricesHtml = await pricesRes.text();
  const allCat = await allCatRes.json();
  const catFilter = await catFilterRes.json();
  const searchCat = await searchRes.json();

  const custRes = await jsonReq("POST", "/api/auth/signup", {
    email: `featcust${Date.now()}@gmail.com`,
    password: "Test123456!",
    role: "customer",
    fullName: "Feature Test Customer",
  });
  const custData = await custRes.json();
  if (custData?.userId) createdUserIds.push(custData.userId);
  const custCookieMatch = (custRes.headers.get("set-cookie") || "").match(
    /zerocut_access=([^;]+)/
  );
  const custToken = custCookieMatch ? custCookieMatch[1] : null;
  const newFormRes = custToken
    ? await fetch(`${baseUrl}/customer/new?problem=Leaking%20tap`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${custToken}` },
      })
    : null;
  const newFormHtml = newFormRes?.ok ? await newFormRes.text() : "";

  report(
    "a. /prices lists 40+ items, search/filter work, chip prefill works",
    pricesRes.ok &&
      allCatRes.ok &&
      (allCat.items?.length ?? 0) >= 40 &&
      pricesHtml.includes("Leaking tap") &&
      catFilterRes.ok &&
      catFilter.items?.every((i) => i.category_slug === "plumbing") &&
      searchRes.ok &&
      searchCat.items?.some((i) => i.problem_name === "Leaking tap") &&
      Boolean(newFormRes?.ok) &&
      newFormHtml.includes("Common problems and typical cost") &&
      newFormHtml.includes("Leaking tap at my home") &&
      newFormHtml.includes("Final price is confirmed by the provider"),
    `total=${allCat.items?.length ?? 0} plumbing=${catFilter.items?.length ?? 0} search=${searchCat.items?.length ?? 0} newFormStatus=${newFormRes?.status ?? null} catErr=${JSON.stringify(allCat?.error || null)}`
  );

  // b. Trust badges Gold/Silver/New appear for the 3 demo providers; breakdown sums correctly
  const tierNames = ["Ramesh Plumbing Works", "Krishna LeakFix", "NewGen Home Care"];
  const { data: tierProviders, error: tierErr } = await admin
    .from("providers")
    .select("id,name,trust_score,rating,avg_response_mins,repeat_customer_pct")
    .in("name", tierNames);

  const tierDashboards = [];
  for (const tp of tierProviders || []) {
    const dRes = await fetch(`${baseUrl}/api/providers/${tp.id}/dashboard`);
    const dData = await dRes.json();
    const { data: ratingsRows } = await admin
      .from("provider_ratings")
      .select("id")
      .eq("provider_id", tp.id);
    const b = dData?.trustBreakdown;
    const sumContrib = b
      ? Math.round(
          (b.ratingContribution || 0) +
            (b.responseContribution || 0) +
            (b.repeatContribution || 0) +
            (b.followupContribution || 0)
        )
      : -1;
    tierDashboards.push({
      name: tp.name,
      badge: dData?.provider?.trustBadge,
      score: tp.trust_score,
      sumContrib,
      ratingsCount: ratingsRows?.length ?? 0,
    });
  }
  const badges = new Set(tierDashboards.map((t) => t.badge));
  const allHave10Ratings =
    tierDashboards.length === 3 &&
    tierDashboards.every((t) => t.ratingsCount >= 10 && Math.abs(t.score - t.sumContrib) <= 1);
  report(
    "b. Trust badges Gold/Silver/New appear for 3 demo providers; breakdown sums correctly",
    !tierErr &&
      badges.has("Gold") &&
      badges.has("Silver") &&
      badges.has("New") &&
      allHave10Ratings,
    `tiers=${JSON.stringify(tierDashboards)} err=${JSON.stringify(tierErr)}`
  );

  // c. Completing an AC job creates a reminder with next_due ~6 months ahead, visible on both sides + Send reminder now
  const { data: acProv } = await admin
    .from("providers")
    .select("id,name")
    .ilike("name", "Cool Breeze AC Care")
    .maybeSingle();

  const acDiagRes = await jsonReq(
    "POST",
    "/api/agent/diagnose",
    { description: "AC service and cooling check", cityName: "Bengaluru" },
    custToken
  );
  const acDiagData = await acDiagRes.json();
  const acJobId = acDiagData?.jobId || null;
  if (acJobId) createdJobIds.push(acJobId);

  let acReminder = null;
  let acNotifyRes = null;
  if (acJobId && acProv?.id) {
    await jsonReq("PATCH", `/api/jobs/${acJobId}/status`, {
      status: "requested",
      providerId: acProv.id,
    });
    await jsonReq("PATCH", `/api/jobs/${acJobId}/status`, { status: "accepted" });
    await jsonReq("PATCH", `/api/jobs/${acJobId}/status`, { status: "on_the_way" });
    await jsonReq("PATCH", `/api/jobs/${acJobId}/status`, { status: "in_progress" });
    await jsonReq("PATCH", `/api/jobs/${acJobId}/status`, {
      status: "completed",
      finalAmount: 1200,
    });

    const [provDashRes, remRes] = await Promise.all([
      fetch(`${baseUrl}/api/providers/${acProv.id}/dashboard`),
      fetch(`${baseUrl}/api/reminders?providerId=${acProv.id}`),
    ]);
    const provDash = await provDashRes.json();
    const remData = await remRes.json();
    acReminder = (remData?.reminders || []).find((r) => r.service === "AC service");

    if (acReminder?.id) {
      acNotifyRes = await jsonReq("POST", "/api/reminders/send", {
        reminderId: acReminder.id,
        customerId: acReminder.customer_id,
        providerId: acProv.id,
        service: "AC service",
      });
    }
    const monthsDiff = acReminder?.next_due
      ? (new Date(acReminder.next_due).getTime() - Date.now()) / (30 * 86400000)
      : -1;
    const onProviderSide = (provDash?.reminders || []).some(
      (r) => r.service === "AC service"
    );

    report(
      "c. Completing AC job creates ~6 month reminder visible on both sides & Send reminder creates notification",
      Boolean(acReminder?.id) &&
        monthsDiff >= 5.5 &&
        monthsDiff <= 6.5 &&
        onProviderSide &&
        Boolean(acNotifyRes?.ok),
      `reminder=${JSON.stringify(acReminder)} monthsAhead=${monthsDiff.toFixed(2)} onProviderSide=${onProviderSide} notifyStatus=${acNotifyRes?.status ?? null}`
    );
  } else {
    report(
      "c. Completing AC job creates ~6 month reminder visible on both sides",
      false,
      `acJobId=${acJobId} acProv=${JSON.stringify(acProv)} diagErr=${JSON.stringify(acDiagData)}`
    );
  }

  // d. Follow-up "No" lowers trust score in DB, flags provider, logs agent event
  const { data: testCity } = await admin.from("cities").select("id,name").limit(1).maybeSingle();
  const { data: fuProv, error: fuProvErr } = await admin
    .from("providers")
    .insert({
      name: `Stage4 FollowupPro ${Date.now()}`,
      city_id: testCity?.id,
      skills: ["plumbing"],
      rating: 4.8,
      avg_response_mins: 15,
      repeat_customer_pct: 80,
      trust_score: 90,
      available: true,
      subscription_status: "active",
      flagged: false,
    })
    .select("id,trust_score")
    .maybeSingle();
  if (fuProv?.id) createdProviderIds.push(fuProv.id);

  const fuDiag1 = await jsonReq("POST", "/api/agent/diagnose", {
    description: "Leaking tap repair",
    cityName: testCity?.name || "Bengaluru",
  });
  const fuJob1Id = (await fuDiag1.json())?.jobId || null;
  if (fuJob1Id) createdJobIds.push(fuJob1Id);

  let noAfterProv = null;
  let noEvents = [];
  if (fuJob1Id && fuProv?.id) {
    await jsonReq("PATCH", `/api/jobs/${fuJob1Id}/status`, { status: "requested", providerId: fuProv.id });
    await jsonReq("PATCH", `/api/jobs/${fuJob1Id}/status`, { status: "accepted" });
    await jsonReq("PATCH", `/api/jobs/${fuJob1Id}/status`, { status: "on_the_way" });
    await jsonReq("PATCH", `/api/jobs/${fuJob1Id}/status`, { status: "in_progress" });
    await jsonReq("PATCH", `/api/jobs/${fuJob1Id}/status`, { status: "completed", finalAmount: 700 });

    const simNoRes = await jsonReq("POST", "/api/followups/simulate", {
      jobId: fuJob1Id,
      response: "no",
      comment: "Still dripping",
    });
    await simNoRes.json();
    const { data: afterP } = await admin
      .from("providers")
      .select("trust_score,flagged,flag_reason")
      .eq("id", fuProv.id)
      .maybeSingle();
    noAfterProv = afterP;
    const evRes = await fetch(`${baseUrl}/api/jobs/${fuJob1Id}/events`);
    noEvents = (await evRes.json())?.events || [];
  }
  const hasFlagEvent = noEvents.some(
    (e) =>
      e.agent === "followup" &&
      e.message.includes("Follow-up agent: issue not resolved, provider flagged")
  );
  report(
    "d. Follow-up 'No' lowers trust score in DB, flags provider, logs agent event",
    !fuProvErr &&
      Boolean(fuProv?.id) &&
      Boolean(noAfterProv) &&
      noAfterProv.trust_score < fuProv.trust_score &&
      noAfterProv.flagged === true &&
      hasFlagEvent,
    `beforeScore=${fuProv?.trust_score ?? null} after=${JSON.stringify(noAfterProv)} hasFlagEvent=${hasFlagEvent}`
  );

  // e. Follow-up "Yes" resolves it with no drop
  const { data: yesProv } = await admin
    .from("providers")
    .insert({
      name: `Stage4 YesPro ${Date.now()}`,
      city_id: testCity?.id,
      skills: ["plumbing"],
      rating: 4.5,
      avg_response_mins: 30,
      repeat_customer_pct: 60,
      trust_score: 75,
      available: true,
      subscription_status: "active",
      flagged: false,
    })
    .select("id,trust_score")
    .maybeSingle();
  if (yesProv?.id) createdProviderIds.push(yesProv.id);

  const fuDiag2 = await jsonReq("POST", "/api/agent/diagnose", {
    description: "Clogged drain repair",
    cityName: testCity?.name || "Bengaluru",
  });
  const fuJob2Id = (await fuDiag2.json())?.jobId || null;
  if (fuJob2Id) createdJobIds.push(fuJob2Id);

  let yesAfterProv = null;
  let yesFollowupRow = null;
  if (fuJob2Id && yesProv?.id) {
    await jsonReq("PATCH", `/api/jobs/${fuJob2Id}/status`, { status: "requested", providerId: yesProv.id });
    await jsonReq("PATCH", `/api/jobs/${fuJob2Id}/status`, { status: "accepted" });
    await jsonReq("PATCH", `/api/jobs/${fuJob2Id}/status`, { status: "on_the_way" });
    await jsonReq("PATCH", `/api/jobs/${fuJob2Id}/status`, { status: "in_progress" });
    await jsonReq("PATCH", `/api/jobs/${fuJob2Id}/status`, { status: "completed", finalAmount: 650 });

    await jsonReq("POST", "/api/followups/simulate", {
      jobId: fuJob2Id,
      response: "yes",
      comment: "Fixed completely",
    });
    const [{ data: afterP }, { data: fuRow }] = await Promise.all([
      admin.from("providers").select("trust_score,flagged").eq("id", yesProv.id).maybeSingle(),
      admin.from("followups").select("response,resolved,comment").eq("job_id", fuJob2Id).maybeSingle(),
    ]);
    yesAfterProv = afterP;
    yesFollowupRow = fuRow;
  }
  report(
    "e. Follow-up 'Yes' resolves it, with no drop",
    Boolean(yesProv?.id) &&
      yesFollowupRow?.response === "yes" &&
      yesFollowupRow?.resolved === true &&
      yesAfterProv?.flagged === false &&
      yesAfterProv?.trust_score >= yesProv?.trust_score,
    `beforeScore=${yesProv?.trust_score ?? null} after=${JSON.stringify(yesAfterProv)} followup=${JSON.stringify(yesFollowupRow)}`
  );
} finally {
  if (createdJobIds.length) {
    await admin.from("agent_events").delete().in("job_id", createdJobIds);
    await admin.from("job_requests").delete().in("job_id", createdJobIds);
    await admin.from("followups").delete().in("job_id", createdJobIds);
    await admin.from("jobs").delete().in("id", createdJobIds);
  }
  if (createdProviderIds.length) {
    await admin.from("notifications").delete().in("provider_id", createdProviderIds);
    await admin.from("maintenance_reminders").delete().in("provider_id", createdProviderIds);
    await admin.from("provider_ratings").delete().in("provider_id", createdProviderIds);
    await admin.from("providers").delete().in("id", createdProviderIds);
  }
  if (createdUserIds.length) {
    await admin.from("profiles").delete().in("id", createdUserIds);
    for (const id of createdUserIds) await admin.auth.admin.deleteUser(id);
  }
  console.log(
    `CLEANUP | deletedJobs=${createdJobIds.length} deletedProviders=${createdProviderIds.length} deletedUsers=${createdUserIds.length}`
  );
}

if (failures > 0) {
  console.log(`PRODUCTION_FEATURES_FAIL_COUNT=${failures}`);
  process.exit(1);
}
console.log("PRODUCTION_FEATURES_ALL_PASS");
