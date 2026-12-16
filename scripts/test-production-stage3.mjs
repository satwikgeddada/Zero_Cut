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

async function jsonReq(method, path, body) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const stamp = Date.now();
const createdJobIds = [];
const createdProviderIds = [];

try {
  // Ensure cities exist
  const { data: cities } = await admin.from("cities").select("id,name").limit(2);
  const cityA = cities?.[0];
  const cityB = cities?.[1] || cityA;

  // Create Provider A (plumbing in cityA), Provider A2 (plumbing backup in cityA), and Provider B (cooking in cityB)
  const providerDefs = [
    {
      key: "A",
      name: `Stage3 PlumberA ${stamp}`,
      city_id: cityA?.id || null,
      skills: ["plumbing", "ac-repair"],
      lat: 16.58,
      lng: 82.01,
      available: true,
      subscription_status: "active",
      trust_score: 90,
      rating: 4.9,
      avg_response_mins: 15,
    },
    {
      key: "A2",
      name: `Stage3 PlumberA2 ${stamp}`,
      city_id: cityA?.id || null,
      skills: ["plumbing"],
      lat: 16.585,
      lng: 82.015,
      available: true,
      subscription_status: "active",
      trust_score: 84,
      rating: 4.6,
      avg_response_mins: 20,
    },
    {
      key: "B",
      name: `Stage3 CookB ${stamp}`,
      city_id: cityB?.id || null,
      skills: ["cooking"],
      lat: 28.61,
      lng: 77.2,
      available: true,
      subscription_status: "active",
      trust_score: 80,
      rating: 4.5,
      avg_response_mins: 25,
    },
  ];

  const providers = {};
  let providerSetupErr = null;
  for (const def of providerDefs) {
    const { key, ...row } = def;
    const { data, error } = await admin
      .from("providers")
      .insert({ ...row, phone: "+91 90000 00300" })
      .select("id,name")
      .maybeSingle();
    if (error || !data?.id) {
      providerSetupErr = error || new Error(`Failed creating provider ${key}`);
      break;
    }
    providers[key] = data;
    createdProviderIds.push(data.id);
  }

  // Test e + a setup: Diagnose a new AC + plumbing job
  const diagRes = await jsonReq("POST", "/api/agent/diagnose", {
    description: "AC not cooling and leaking tap in kitchen",
    cityName: cityA?.name || "Mumbai",
    lat: 16.5787,
    lng: 82.0064,
  });
  const diagData = await diagRes.json();
  const jobId = diagData?.jobId || null;
  if (jobId) createdJobIds.push(jobId);

  const matchRes = await jsonReq("POST", "/api/agent/match", {
    jobId: jobId || undefined,
    issues: [{ skill: "plumbing", price_min: 500, price_max: 1000 }],
    lat: 16.5787,
    lng: 82.0064,
    cityName: cityA?.name || "Mumbai",
  });
  const matchData = await matchRes.json();

  // Test e: agent_events has diagnosis, pricing, matching entries for a new job
  let eventsRes = null;
  let eventsData = null;
  if (jobId) {
    eventsRes = await fetch(`${baseUrl}/api/jobs/${jobId}/events`);
    eventsData = await eventsRes.json();
  }
  const eventAgents = new Set((eventsData?.events || []).map((e) => e.agent));
  report(
    "e. agent_events has diagnosis, pricing, matching entries for a new job",
    Boolean(jobId) &&
      diagRes.ok &&
      matchRes.ok &&
      Boolean(eventsRes?.ok) &&
      eventAgents.has("diagnosis") &&
      eventAgents.has("pricing") &&
      eventAgents.has("matching"),
    `jobId=${jobId} diagStatus=${diagRes.status} matchStatus=${matchRes.status} agents=${Array.from(eventAgents).join(",")} eventsError=${JSON.stringify(eventsData?.error || diagData?.details || null)}`
  );

  // Test a: Cannot reach "requested" without a provider; invalid jumps return errors
  let noProvRes = null;
  let noProvData = null;
  let badJump1 = null;
  let badJump2 = null;
  if (jobId) {
    noProvRes = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "requested",
    });
    noProvData = await noProvRes.json();

    badJump1 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "accepted",
    });
    badJump2 = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "completed",
      finalAmount: 500,
    });
  }
  report(
    "a. Cannot reach requested without provider; invalid jumps return errors",
    Boolean(jobId) &&
      noProvRes?.status === 400 &&
      badJump1?.status === 400 &&
      badJump2?.status === 400,
    `noProvStatus=${noProvRes?.status ?? null} noProvMsg=${JSON.stringify(noProvData?.error || null)} diagToAccepted=${badJump1?.status ?? null} diagToCompleted=${badJump2?.status ?? null}`
  );

  // Move diagnosed -> matched -> requested with Provider A
  let reqRes = null;
  let reqData = null;
  if (jobId && providers.A?.id) {
    await jsonReq("PATCH", `/api/jobs/${jobId}/status`, { status: "matched" });
    reqRes = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "requested",
      providerId: providers.A.id,
      bookedSlot: "Today, 4:00 PM – 6:00 PM",
      bookedAddress: "Amalapuram",
      bookedNotes: "Call at gate",
    });
    reqData = await reqRes.json();
  }

  // Test b: Provider A sees the request, Provider B (other skill/city) does not
  let dashAData = null;
  let dashBData = null;
  let dashAStatus = null;
  let dashBStatus = null;
  if (providers.A?.id && providers.B?.id) {
    const [resA, resB] = await Promise.all([
      fetch(`${baseUrl}/api/providers/${providers.A.id}/dashboard`),
      fetch(`${baseUrl}/api/providers/${providers.B.id}/dashboard`),
    ]);
    dashAStatus = resA.status;
    dashBStatus = resB.status;
    dashAData = await resA.json();
    dashBData = await resB.json();
  }
  const aSees = (dashAData?.incomingJobs || []).some((j) => j.id === jobId);
  const bSees = (dashBData?.incomingJobs || []).some((j) => j.id === jobId);
  report(
    "b. Provider A sees the request, provider B (other skill/city) does not",
    !providerSetupErr &&
      Boolean(jobId) &&
      Boolean(reqRes?.ok) &&
      dashAStatus === 200 &&
      dashBStatus === 200 &&
      aSees &&
      !bSees,
    `reqStatus=${reqRes?.status ?? null} dashAStatus=${dashAStatus} aSees=${aSees} dashBStatus=${dashBStatus} bSees=${bSees} err=${JSON.stringify(providerSetupErr || reqData?.details || null)}`
  );

  // Test c: Accept > on_the_way > in_progress > completed; customer API reflects each state
  const statesObserved = [];
  let skipJumpStatus = null;
  if (jobId && reqRes?.ok) {
    const acc = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "accepted",
    });
    const accPoll = await (await fetch(`${baseUrl}/api/jobs/${jobId}/status`)).json();
    if (acc.ok) statesObserved.push(accPoll.status);

    // Invalid skip: accepted -> completed must fail
    const skipRes = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "completed",
      finalAmount: 900,
    });
    skipJumpStatus = skipRes.status;

    const otw = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "on_the_way",
    });
    const otwPoll = await (await fetch(`${baseUrl}/api/jobs/${jobId}/status`)).json();
    if (otw.ok) statesObserved.push(otwPoll.status);

    const inp = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "in_progress",
    });
    const inpPoll = await (await fetch(`${baseUrl}/api/jobs/${jobId}/status`)).json();
    if (inp.ok) statesObserved.push(inpPoll.status);

    const cmp = await jsonReq("PATCH", `/api/jobs/${jobId}/status`, {
      status: "completed",
      finalAmount: 950,
    });
    const cmpPoll = await (await fetch(`${baseUrl}/api/jobs/${jobId}/status`)).json();
    if (cmp.ok) statesObserved.push(cmpPoll.status);
  }
  report(
    "c. Accept > on the way > in progress > completed; customer API reflects each state",
    statesObserved.join(">") === "accepted>on_the_way>in_progress>completed" &&
      skipJumpStatus === 400,
    `observed=${statesObserved.join(">")} acceptedToCompletedStatus=${skipJumpStatus}`
  );

  // Test f: Completion saves final_amount, completed_at, creates follow-up and reminder
  let jobAfterComplete = null;
  let followupRow = null;
  let reminderRow = null;
  if (jobId) {
    const jRes = await admin
      .from("jobs")
      .select("id,status,final_amount,completed_at,customer_id")
      .eq("id", jobId)
      .maybeSingle();
    jobAfterComplete = jRes.data;

    const fRes = await admin
      .from("followups")
      .select("id,job_id,due_at,resolved")
      .eq("job_id", jobId)
      .maybeSingle();
    followupRow = fRes.data;

    if (jobAfterComplete?.customer_id) {
      const rRes = await admin
        .from("maintenance_reminders")
        .select("id,service,next_due,provider_id")
        .eq("customer_id", jobAfterComplete.customer_id)
        .eq("service", "AC service")
        .maybeSingle();
      reminderRow = rRes.data;
    }
  }
  const followupDays = followupRow?.due_at
    ? (new Date(followupRow.due_at).getTime() - Date.now()) / 86400000
    : -1;
  report(
    "f. Completion saves final_amount, completed_at, creates follow-up and reminder",
    jobAfterComplete?.status === "completed" &&
      jobAfterComplete?.final_amount === 950 &&
      Boolean(jobAfterComplete?.completed_at) &&
      Boolean(followupRow?.id) &&
      followupDays >= 6 &&
      followupDays <= 8 &&
      Boolean(reminderRow?.id),
    `job=${JSON.stringify(jobAfterComplete)} followup=${JSON.stringify(followupRow)} followupDays=${followupDays.toFixed(1)} reminder=${JSON.stringify(reminderRow)}`
  );

  // Test d: Decline moves the job to the next-best provider and logs an agent event
  const diag2Res = await jsonReq("POST", "/api/agent/diagnose", {
    description: "Leaking tap in bathroom",
    cityName: cityA?.name || "Mumbai",
    lat: 16.5787,
    lng: 82.0064,
  });
  const diag2Data = await diag2Res.json();
  const job2Id = diag2Data?.jobId || null;
  if (job2Id) createdJobIds.push(job2Id);

  let declineRes = null;
  let declineData = null;
  let job2Events = [];
  if (job2Id && providers.A?.id) {
    await jsonReq("PATCH", `/api/jobs/${job2Id}/status`, {
      status: "requested",
      providerId: providers.A.id,
    });
    declineRes = await jsonReq("PATCH", `/api/jobs/${job2Id}/status`, {
      status: "declined",
      providerId: providers.A.id,
    });
    declineData = await declineRes.json();
    const evRes = await fetch(`${baseUrl}/api/jobs/${job2Id}/events`);
    job2Events = (await evRes.json())?.events || [];
  }
  const hasDeclineMatchingEvent = job2Events.some(
    (e) =>
      e.agent === "matching" &&
      e.message.toLowerCase().includes("declined")
  );
  report(
    "d. Decline moves the job to the next-best provider and logs an agent event",
    Boolean(job2Id) &&
      Boolean(declineRes?.ok) &&
      declineData?.status === "requested" &&
      Boolean(declineData?.provider_id) &&
      declineData.provider_id !== providers.A?.id &&
      hasDeclineMatchingEvent,
    `job2Id=${job2Id} declineStatus=${declineRes?.status ?? null} oldProvider=${providers.A?.id || null} newProvider=${declineData?.provider_id || null} hasMatchingEvent=${hasDeclineMatchingEvent} details=${JSON.stringify(declineData?.details || declineData?.error || null)}`
  );

  // Test g: Realtime/polling updates visible within 5 seconds
  let syncPass = false;
  let elapsedMs = -1;
  if (job2Id && declineData?.provider_id) {
    const t0 = Date.now();
    const accept2 = await jsonReq("PATCH", `/api/jobs/${job2Id}/status`, {
      status: "accepted",
    });
    const [pollStatusRes, dashNextRes] = await Promise.all([
      fetch(`${baseUrl}/api/jobs/${job2Id}/status`, { cache: "no-store" }),
      fetch(`${baseUrl}/api/providers/${declineData.provider_id}/dashboard`, {
        cache: "no-store",
      }),
    ]);
    const pollStatus = await pollStatusRes.json();
    const dashNext = await dashNextRes.json();
    elapsedMs = Date.now() - t0;
    const activeOnProvider = (dashNext?.activeJobs || []).some(
      (j) => j.id === job2Id && j.status === "accepted"
    );
    syncPass =
      accept2.ok &&
      pollStatus.status === "accepted" &&
      activeOnProvider &&
      elapsedMs < 5000;
  }
  report(
    "g. Realtime/polling updates visible within 5 seconds",
    syncPass,
    `elapsedMs=${elapsedMs}`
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
    await admin.from("providers").delete().in("id", createdProviderIds);
  }
  console.log(
    `CLEANUP | deletedJobs=${createdJobIds.length} deletedProviders=${createdProviderIds.length}`
  );
}

if (failures > 0) {
  console.log(`PRODUCTION_STAGE3_FAIL_COUNT=${failures}`);
  process.exit(1);
}
console.log("PRODUCTION_STAGE3_ALL_PASS");
