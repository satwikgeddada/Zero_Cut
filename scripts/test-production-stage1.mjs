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

async function jsonPost(path, body, accessToken) {
  const headers = { "content-type": "application/json" };
  if (accessToken) headers.cookie = `zerocut_access=${accessToken}`;
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function getAccessToken(setCookie) {
  if (!setCookie) return null;
  const match = setCookie.match(/zerocut_access=([^;]+)/);
  return match ? match[1] : null;
}

const stamp = Date.now();
const customerEmail = `stagecustomer${stamp}@gmail.com`;
const providerEmail = `stageprovider${stamp}@gmail.com`;
const customerBEmail = `stagecustomerb${stamp}@gmail.com`;
const password = "Test123456!";

const createdUserIds = [];
const createdProviderIds = [];
const createdJobIds = [];

try {
  // 1. Customer signup via Supabase admin API + login cookie check
  const customerCreated = await admin.auth.admin.createUser({
    email: customerEmail,
    password,
    email_confirm: true,
    user_metadata: { role: "customer", full_name: "Stage One Customer" },
  });
  const customerUser = customerCreated.data?.user || null;
  if (customerUser?.id) createdUserIds.push(customerUser.id);

  let customerAccess = null;
  let customerLoginStatus = null;
  let customerLoginData = null;
  if (customerUser?.id) {
    const loginRes = await jsonPost("/api/auth/login", {
      email: customerEmail,
      password,
    });
    customerLoginStatus = loginRes.status;
    customerLoginData = await loginRes.json();
    customerAccess = getAccessToken(loginRes.headers.get("set-cookie"));
  }
  report(
    "a. Customer signup creates customer user and session",
    !customerCreated.error &&
      Boolean(customerUser?.id) &&
      customerLoginStatus === 200 &&
      customerLoginData?.role === "customer" &&
      Boolean(customerAccess),
    `userId=${customerUser?.id || null} createError=${JSON.stringify(customerCreated.error)} loginStatus=${customerLoginStatus} login=${JSON.stringify(customerLoginData)} hasCookie=${Boolean(customerAccess)}`
  );

  // 2. Provider signup via Supabase admin API + login cookie check
  const providerCreated = await admin.auth.admin.createUser({
    email: providerEmail,
    password,
    email_confirm: true,
    user_metadata: { role: "provider", full_name: "Stage One Provider" },
  });
  const providerUser = providerCreated.data?.user || null;
  if (providerUser?.id) createdUserIds.push(providerUser.id);

  let providerAccess = null;
  let providerLoginStatus = null;
  let providerLoginData = null;
  if (providerUser?.id) {
    const loginRes = await jsonPost("/api/auth/login", {
      email: providerEmail,
      password,
    });
    providerLoginStatus = loginRes.status;
    providerLoginData = await loginRes.json();
    providerAccess = getAccessToken(loginRes.headers.get("set-cookie"));
  }
  report(
    "a. Provider signup creates provider user and session",
    !providerCreated.error &&
      Boolean(providerUser?.id) &&
      providerLoginStatus === 200 &&
      providerLoginData?.role === "provider" &&
      Boolean(providerAccess),
    `userId=${providerUser?.id || null} createError=${JSON.stringify(providerCreated.error)} loginStatus=${providerLoginStatus} login=${JSON.stringify(providerLoginData)} hasCookie=${Boolean(providerAccess)}`
  );

  // 3. Profile roles populated by auth trigger (must match exact created user IDs)
  let profiles = null;
  let profileError = null;
  if (customerUser?.id && providerUser?.id) {
    const res = await admin
      .from("profiles")
      .select("id,role,full_name")
      .in("id", [customerUser.id, providerUser.id]);
    profiles = res.data;
    profileError = res.error;
  }
  const customerProfile = profiles?.find((p) => p.id === customerUser?.id);
  const providerProfile = profiles?.find((p) => p.id === providerUser?.id);
  report(
    "a. Profile rows have correct roles",
    Boolean(customerUser?.id) &&
      Boolean(providerUser?.id) &&
      !profileError &&
      customerProfile?.role === "customer" &&
      providerProfile?.role === "provider",
    `profiles=${JSON.stringify(profiles)} error=${JSON.stringify(profileError)}`
  );

  // 4. Role redirects (must have valid sessions and own area must return 200 so redirects aren't an infinite loop)
  const customerOwnPage = customerAccess
    ? await fetch(`${baseUrl}/customer/new`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${customerAccess}` },
      })
    : null;
  const customerProviderPage = customerAccess
    ? await fetch(`${baseUrl}/provider`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${customerAccess}` },
      })
    : null;
  const customerRedirectLocation =
    customerProviderPage?.headers.get("location") || "";
  report(
    "b. Customer cannot open provider area",
    Boolean(customerAccess) &&
      customerOwnPage?.status === 200 &&
      Boolean(customerProviderPage) &&
      customerProviderPage.status >= 300 &&
      customerProviderPage.status < 400 &&
      customerRedirectLocation.includes("/customer"),
    `hasCookie=${Boolean(customerAccess)} ownStatus=${customerOwnPage?.status ?? null} providerStatus=${customerProviderPage?.status ?? null} location=${customerRedirectLocation}`
  );

  const providerOwnPage = providerAccess
    ? await fetch(`${baseUrl}/provider`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${providerAccess}` },
      })
    : null;
  const providerCustomerPage = providerAccess
    ? await fetch(`${baseUrl}/customer/new`, {
        redirect: "manual",
        headers: { cookie: `zerocut_access=${providerAccess}` },
      })
    : null;
  const providerRedirectLocation =
    providerCustomerPage?.headers.get("location") || "";
  report(
    "b. Provider cannot open customer area",
    Boolean(providerAccess) &&
      providerOwnPage?.status === 200 &&
      Boolean(providerCustomerPage) &&
      providerCustomerPage.status >= 300 &&
      providerCustomerPage.status < 400 &&
      providerRedirectLocation.includes("/provider"),
    `hasCookie=${Boolean(providerAccess)} ownStatus=${providerOwnPage?.status ?? null} customerStatus=${providerCustomerPage?.status ?? null} location=${providerRedirectLocation}`
  );

  // 5. Provider onboarding creates/updates provider row with lat/lng/skills
  const onboarding = providerAccess
    ? await jsonPost(
        "/api/provider/onboarding",
        {
          name: `Stage Provider ${stamp}`,
          phone: "+91 90000 00103",
          cityName: "Amalapuram",
          skills: ["plumbing", "electrical"],
          lat: 16.5787,
          lng: 82.0064,
          serviceRadiusKm: 18,
          pricePerVisit: 650,
        },
        providerAccess
      )
    : null;
  const onboardingData = onboarding ? await onboarding.json() : null;
  if (onboardingData?.providerId) createdProviderIds.push(onboardingData.providerId);

  report(
    "c. Provider onboarding creates provider row",
    Boolean(providerAccess) &&
      Boolean(onboarding?.ok) &&
      Boolean(onboardingData?.providerId),
    `hasCookie=${Boolean(providerAccess)} status=${onboarding?.status ?? null} response=${JSON.stringify(onboardingData)}`
  );

  let providerRow = null;
  let providerRowError = null;
  if (providerUser?.id) {
    const result = await admin
      .from("providers")
      .select("id,user_id,name,skills,lat,lng,city_id")
      .eq("user_id", providerUser.id)
      .maybeSingle();
    providerRow = result.data;
    providerRowError = result.error;
    if (providerRow?.id && !createdProviderIds.includes(providerRow.id)) {
      createdProviderIds.push(providerRow.id);
    }
  }
  report(
    "c. Onboarding saved lat/lng/skills",
    !providerRowError &&
      Boolean(providerRow?.id) &&
      providerRow.lat === 16.5787 &&
      providerRow.lng === 82.0064 &&
      Array.isArray(providerRow.skills) &&
      providerRow.skills.includes("plumbing") &&
      providerRow.skills.includes("electrical"),
    `provider=${JSON.stringify(providerRow)} error=${JSON.stringify(providerRowError)}`
  );

  // 6. Trial subscription (trialing, trial_ends_at about 30 days ahead)
  let subscription = null;
  let subscriptionError = null;
  if (providerRow?.id) {
    const result = await admin
      .from("subscriptions")
      .select("id,status,trial_ends_at,amount")
      .eq("provider_id", providerRow.id)
      .maybeSingle();
    subscription = result.data;
    subscriptionError = result.error;
  }
  const trialDistance = subscription?.trial_ends_at
    ? (new Date(subscription.trial_ends_at).getTime() - Date.now()) / 86400000
    : -1;
  report(
    "d. New provider subscription is trialing for about 30 days",
    !subscriptionError &&
      Boolean(providerRow?.id) &&
      Boolean(subscription?.id) &&
      subscription.status === "trialing" &&
      subscription.amount === 2000 &&
      trialDistance >= 29 &&
      trialDistance <= 31,
    `subscription=${JSON.stringify(subscription)} distanceDays=${trialDistance.toFixed(2)} error=${JSON.stringify(subscriptionError)}`
  );

  // 7. Expired-trial provider hidden from matching (fail loudly if setup missing)
  let expireError = null;
  if (providerRow?.id && subscription?.id) {
    const res = await admin
      .from("subscriptions")
      .update({
        status: "trialing",
        trial_ends_at: new Date(Date.now() - 86400000).toISOString(),
      })
      .eq("provider_id", providerRow.id);
    expireError = res.error;
  }
  const expiredMatch = await jsonPost("/api/agent/match", {
    issues: [{ skill: "plumbing", price_min: 500, price_max: 1000 }],
    cityName: "Amalapuram",
  });
  const expiredMatchData = await expiredMatch.json();
  const expiredHidden =
    Boolean(providerRow?.id) &&
    Boolean(subscription?.id) &&
    !expireError &&
    expiredMatch.ok &&
    Array.isArray(expiredMatchData?.providers) &&
    !expiredMatchData.providers.some(
      (provider) => provider.id === providerRow.id
    );
  report(
    "e. Expired trial provider is hidden from matching",
    expiredHidden,
    `providerId=${providerRow?.id || null} subscriptionId=${subscription?.id || null} expireError=${JSON.stringify(expireError)} matchStatus=${expiredMatch.status} returnedIds=${expiredMatchData?.providers?.map((p) => p.id).join(",") || ""}`
  );

  // 8. Mock activation sets status active
  const activate = providerAccess
    ? await jsonPost("/api/provider/subscription", {}, providerAccess)
    : null;
  const activateData = activate ? await activate.json() : null;
  let activeSubscription = null;
  let activeSubError = null;
  if (providerRow?.id) {
    const result = await admin
      .from("subscriptions")
      .select("status,current_period_end,amount")
      .eq("provider_id", providerRow.id)
      .maybeSingle();
    activeSubscription = result.data;
    activeSubError = result.error;
  }
  report(
    "f. Mock activation sets status active",
    Boolean(providerAccess) &&
      Boolean(providerRow?.id) &&
      Boolean(activate?.ok) &&
      !activeSubError &&
      activeSubscription?.status === "active" &&
      activeSubscription.amount === 2000 &&
      Boolean(activeSubscription.current_period_end),
    `activateStatus=${activate?.status ?? null} response=${JSON.stringify(activateData)} subscription=${JSON.stringify(activeSubscription)} error=${JSON.stringify(activeSubError)}`
  );

  // 9. RLS: Customer A cannot read Customer B jobs (fail loudly if setup rows missing)
  const customerBCreated = await admin.auth.admin.createUser({
    email: customerBEmail,
    password,
    email_confirm: true,
    user_metadata: { role: "customer", full_name: "Stage One Customer B" },
  });
  const customerB = customerBCreated.data?.user || null;
  if (customerB?.id) createdUserIds.push(customerB.id);

  let insertedJobs = null;
  let jobInsertError = null;
  if (customerUser?.id && customerB?.id) {
    const res = await admin
      .from("jobs")
      .insert([
        {
          description: "Customer A private job",
          status: "pending",
          customer_user_id: customerUser.id,
        },
        {
          description: "Customer B private job",
          status: "pending",
          customer_user_id: customerB.id,
        },
      ])
      .select("id,customer_user_id");
    insertedJobs = res.data;
    jobInsertError = res.error;
    for (const j of insertedJobs || []) {
      createdJobIds.push(j.id);
    }
  }
  const jobA = insertedJobs?.find((j) => j.customer_user_id === customerUser?.id);
  const jobB = insertedJobs?.find((j) => j.customer_user_id === customerB?.id);

  const anonKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const customerASignIn =
    customerUser?.id && anonKey
      ? await createClient(env.SUPABASE_URL, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        }).auth.signInWithPassword({
          email: customerEmail,
          password,
        })
      : null;

  let aJobs = null;
  let rlsError = null;
  let crossRead = null;
  if (customerASignIn?.data?.session && anonKey) {
    const customerARLS = createClient(env.SUPABASE_URL, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await customerARLS.auth.setSession({
      access_token: customerASignIn.data.session.access_token,
      refresh_token: customerASignIn.data.session.refresh_token,
    });
    const ownRes = await customerARLS
      .from("jobs")
      .select("id,description,customer_user_id")
      .eq("customer_user_id", customerUser.id);
    aJobs = ownRes.data;
    rlsError = ownRes.error;
    crossRead = await customerARLS
      .from("jobs")
      .select("id,description,customer_user_id")
      .eq("customer_user_id", customerB.id);
  }

  report(
    "g. Customer A cannot read Customer B jobs",
    !customerBCreated.error &&
      !jobInsertError &&
      Boolean(jobA?.id) &&
      Boolean(jobB?.id) &&
      Boolean(customerASignIn?.data?.session) &&
      !rlsError &&
      !crossRead?.error &&
      Array.isArray(aJobs) &&
      aJobs.some((job) => job.id === jobA.id) &&
      aJobs.every((job) => job.customer_user_id === customerUser.id) &&
      Array.isArray(crossRead?.data) &&
      crossRead.data.length === 0,
    `jobInsertError=${JSON.stringify(jobInsertError)} own=${JSON.stringify(aJobs)} cross=${JSON.stringify(crossRead?.data)} error=${JSON.stringify(crossRead?.error || rlsError || customerASignIn?.error)}`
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
    await admin.from("providers").delete().in("user_id", createdUserIds);
    await admin.from("profiles").delete().in("id", createdUserIds);
    for (const userId of createdUserIds) {
      await admin.auth.admin.deleteUser(userId);
    }
  }
  console.log(`CLEANUP | deletedUsers=${createdUserIds.length} deletedProviders=${createdProviderIds.length} deletedJobs=${createdJobIds.length}`);
}

if (failures > 0) {
  console.log(`PRODUCTION_STAGE1_FAIL_COUNT=${failures}`);
  process.exit(1);
}
console.log("PRODUCTION_STAGE1_ALL_PASS");
