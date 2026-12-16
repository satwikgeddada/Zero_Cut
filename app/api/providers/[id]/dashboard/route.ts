import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calculateTrustBreakdown } from "@/lib/trust";
import { haversineKm } from "@/lib/geo";
import { processTimedOutJobRequest } from "@/lib/jobReassign";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = createSupabaseServerClient();
  const { data: provider, error: providerError } = await supabase
    .from("providers")
    .select(
      "id,name,phone,city_id,lat,lng,skills,bio,experience_years,photo_url,service_radius_km,price_per_visit,available,rating,avg_response_mins,repeat_customer_pct,trust_score,flagged,flag_reason,cities(name)"
    )
    .eq("id", params.id)
    .maybeSingle();

  if (providerError) {
    return NextResponse.json(
      { error: "Could not load provider", details: providerError.message },
      { status: 500 }
    );
  }
  if (!provider) {
    return NextResponse.json({ error: "Provider not found" }, { status: 404 });
  }

  // Auto-reassign any incoming request that has been ignored for > 10 minutes
  const { data: pendingJobs } = await supabase
    .from("jobs")
    .select("id")
    .eq("provider_id", params.id)
    .eq("status", "requested");

  for (const pending of pendingJobs || []) {
    await processTimedOutJobRequest(supabase, pending.id);
  }

  const { data: jobs } = await supabase
    .from("jobs")
    .select(
      "id,short_id,description,image_url,status,price_min,price_max,final_amount,lat,lng,booked_slot,booked_address,booked_notes,created_at,completed_at,cities(name,lat,lng)"
    )
    .eq("provider_id", params.id)
    .order("created_at", { ascending: false });

  const allJobs = jobs || [];
  const allJobIds = allJobs.map((j) => j.id);

  const [{ data: issuesData }, { data: eventsData }, { data: subscription }] =
    await Promise.all([
      allJobIds.length > 0
        ? supabase
            .from("job_issues")
            .select("id,job_id,problem,skill,urgency")
            .in("job_id", allJobIds)
        : Promise.resolve({ data: [] }),
      allJobIds.length > 0
        ? supabase
            .from("agent_events")
            .select("id,job_id,agent,message,status,created_at")
            .in("job_id", allJobIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      supabase
        .from("subscriptions")
        .select("status,trial_ends_at,current_period_end,amount,plan")
        .eq("provider_id", params.id)
        .maybeSingle(),
    ]);

  const issuesByJob = new Map<
    string,
    Array<{ id: string; problem: string; skill: string; urgency: string }>
  >();
  for (const issue of issuesData || []) {
    const arr = issuesByJob.get(issue.job_id) || [];
    arr.push(issue);
    issuesByJob.set(issue.job_id, arr);
  }

  const eventsByJob = new Map<
    string,
    Array<{
      id: string;
      job_id: string;
      agent: string;
      message: string;
      status: string;
      created_at: string;
    }>
  >();
  for (const ev of eventsData || []) {
    const arr = eventsByJob.get(ev.job_id) || [];
    arr.push(ev);
    eventsByJob.set(ev.job_id, arr);
  }

  const enrichedJobs = allJobs.map((job) => {
    const cityRel = job.cities as
      | { name: string; lat?: number | null; lng?: number | null }[]
      | { name: string; lat?: number | null; lng?: number | null }
      | null
      | undefined;
    const city = Array.isArray(cityRel) ? cityRel[0] : cityRel;
    const jobLat = job.lat ?? city?.lat ?? null;
    const jobLng = job.lng ?? city?.lng ?? null;
    const distanceKm =
      provider.lat != null &&
      provider.lng != null &&
      jobLat != null &&
      jobLng != null
        ? Math.round(haversineKm(provider.lat, provider.lng, jobLat, jobLng) * 10) / 10
        : null;

    return {
      id: job.id,
      short_id: job.short_id || `ZC-${job.id.slice(0, 4).toUpperCase()}`,
      description: job.description,
      image_url: job.image_url,
      status: job.status,
      price_min: job.price_min,
      price_max: job.price_max,
      final_amount: job.final_amount,
      booked_slot: job.booked_slot,
      booked_address: job.booked_address,
      booked_notes: job.booked_notes,
      created_at: job.created_at,
      completed_at: job.completed_at,
      cityName: city?.name || null,
      distanceKm,
      issues: issuesByJob.get(job.id) || [],
      events: eventsByJob.get(job.id) || [],
    };
  });

  const incomingJobs = enrichedJobs.filter((job) => job.status === "requested");
  const activeJobs = enrichedJobs.filter((job) =>
    ["accepted", "on_the_way", "in_progress"].includes(job.status)
  );
  const completedJobs = enrichedJobs.filter((job) =>
    ["completed", "closed"].includes(job.status)
  );

  const totalEarned = completedJobs.reduce(
    (total, job) => total + (job.final_amount || job.price_max || 0),
    0
  );
  const nowDate = new Date();
  const thisMonthEarned = completedJobs
    .filter((job) => {
      if (!job.completed_at) return false;
      const d = new Date(job.completed_at);
      return (
        d.getMonth() === nowDate.getMonth() &&
        d.getFullYear() === nowDate.getFullYear()
      );
    })
    .reduce(
      (total, job) => total + (job.final_amount || job.price_max || 0),
      0
    );
  const commissionTaken = Math.round(totalEarned * 0.25);
  const flatFee = 2000;
  const moneyKept = Math.max(commissionTaken - flatFee, 0);

  const monthFormatter = new Intl.DateTimeFormat("en-IN", { month: "short" });
  const monthly = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (5 - index));
    const monthValue = date.getMonth();
    const yearValue = date.getFullYear();
    const earned = completedJobs
      .filter((job) => {
        if (!job.completed_at) return false;
        const completed = new Date(job.completed_at);
        return (
          completed.getMonth() === monthValue &&
          completed.getFullYear() === yearValue
        );
      })
      .reduce(
        (total, job) => total + (job.final_amount || job.price_max || 0),
        0
      );
    return {
      label: monthFormatter.format(date),
      zerocut: Math.max(earned - 2000 / 6, 0),
      commission: Math.round(earned * 0.75),
    };
  });

  let failedFollowups: Array<{ id: string; job_id: string; comment?: string | null }> = [];
  let followupSuccessPct = 100;
  if (allJobIds.length > 0) {
    const { data: followups } = await supabase
      .from("followups")
      .select("id,job_id,response,comment,resolved")
      .in("job_id", allJobIds)
      .in("response", ["yes", "no"]);
    const answeredList = followups || [];
    failedFollowups = answeredList
      .filter((f) => f.response === "no")
      .map((f) => ({ id: f.id, job_id: f.job_id, comment: f.comment }));
    if (answeredList.length > 0) {
      const yesCount = answeredList.filter((f) => f.response === "yes").length;
      followupSuccessPct = Math.round((yesCount / answeredList.length) * 100);
    }
  }

  const [
    { data: reminders },
    { data: recentRatings },
    { data: dbNotifications },
    { data: allCategories },
    { data: providerSkills },
    { data: requestHistory },
  ] = await Promise.all([
      supabase
        .from("maintenance_reminders")
        .select("id,customer_id,service,next_due,status")
        .eq("provider_id", params.id)
        .order("next_due"),
      supabase
        .from("provider_ratings")
        .select("id,customer_name,rating,comment,created_at")
        .eq("provider_id", params.id)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("notifications")
        .select("id,title,message,type,read,created_at")
        .eq("provider_id", params.id)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase.from("categories").select("id,name,slug").order("name"),
      supabase
        .from("provider_skills")
        .select("id,category_id,price_per_visit,categories(id,name,slug)")
        .eq("provider_id", params.id),
      supabase
        .from("job_requests")
        .select("id,job_id,status,decline_reason,offered_at,responded_at,jobs(short_id,description,status)")
        .eq("provider_id", params.id)
        .order("offered_at", { ascending: false })
        .limit(20),
    ]);

  const breakdown = calculateTrustBreakdown({
    rating: Number(provider.rating || 0),
    avgResponseMins: Number(provider.avg_response_mins ?? 30),
    repeatCustomerPct: Number(provider.repeat_customer_pct ?? 0),
    followupSuccessPct,
  });

  let subscriptionSummary = null;
  if (subscription) {
    const trialEnd = subscription.trial_ends_at
      ? new Date(subscription.trial_ends_at)
      : null;
    const daysLeft =
      subscription.status === "trialing" && trialEnd
        ? Math.max(0, Math.ceil((trialEnd.getTime() - Date.now()) / 86400000))
        : 0;
    subscriptionSummary = { ...subscription, daysLeft };
  }

  return NextResponse.json({
    provider: {
      ...provider,
      trustBadge: breakdown.badge,
    },
    incomingJobs,
    activeJobs,
    completedJobs,
    subscription: subscriptionSummary,
    earnings: {
      totalEarned,
      thisMonthEarned,
      commissionTaken,
      flatFee,
      moneyKept,
      monthly,
    },
    trustBreakdown: {
      rating: Number(provider.rating || 0),
      avgResponseMins: provider.avg_response_mins ?? 0,
      repeatCustomerPct: provider.repeat_customer_pct ?? 0,
      followupSuccessPct,
      ratingScore: breakdown.ratingScore,
      responseScore: breakdown.responseScore,
      repeatScore: breakdown.repeatScore,
      followupScore: breakdown.followupScore,
      ratingContribution: breakdown.ratingContribution,
      responseContribution: breakdown.responseContribution,
      repeatContribution: breakdown.repeatContribution,
      followupContribution: breakdown.followupContribution,
    },
    recentRatings: recentRatings || [],
    notifications: dbNotifications || [],
    allCategories: allCategories || [],
    providerSkills: providerSkills || [],
    requestHistory: requestHistory || [],
    failedFollowups,
    alert:
      provider.flagged || failedFollowups.length > 0
        ? `Follow-up alert: ${failedFollowups.length || 1} customer(s) reported unresolved issues.`
        : null,
    reminders: reminders || [],
  });
}
