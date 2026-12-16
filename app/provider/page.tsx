import { cookies } from "next/headers";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTrustBadge, calculateTrustBreakdown } from "@/lib/trust";
import { haversineKm } from "@/lib/geo";
import {
  ProviderDashboardClient,
  type DashboardPayload,
} from "./ProviderDashboardClient";
import type { AgentEventItem } from "@/components/jobs/AgentTimeline";

export const dynamic = "force-dynamic";

export default async function ProviderDashboardPage({
  searchParams,
}: {
  searchParams: { providerId?: string };
}) {
  const supabase = createSupabaseServerClient();
  const accessToken = cookies().get("zerocut_access")?.value;

  let loggedInProviderId: string | null = null;
  if (accessToken) {
    try {
      const { data: auth } = await supabase.auth.getUser(accessToken);
      if (auth.user) {
        const { data: ownProvider } = await supabase
          .from("providers")
          .select("id")
          .eq("user_id", auth.user.id)
          .maybeSingle();
        loggedInProviderId = ownProvider?.id || null;
      }
    } catch {
      loggedInProviderId = null;
    }
  }

  const { data: providers } = await supabase
    .from("providers")
    .select(
      "id, name, phone, city_id, lat, lng, skills, bio, experience_years, photo_url, service_radius_km, price_per_visit, available, rating, avg_response_mins, repeat_customer_pct, trust_score, flagged, flag_reason, cities(name)"
    )
    .order("name");

  const providerOptions = providers || [];
  const selectedProviderId =
    (loggedInProviderId &&
      providerOptions.find((p) => p.id === loggedInProviderId)?.id) ||
    providerOptions.find((provider) => provider.id === searchParams.providerId)?.id ||
    providerOptions[0]?.id ||
    "";

  if (!selectedProviderId) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Badge tone="green">Provider dashboard</Badge>
        <Card className="mt-6 p-5">
          <p className="text-ink/60">No providers available yet.</p>
        </Card>
      </main>
    );
  }

  const selectedProvider = providerOptions.find(
    (provider) => provider.id === selectedProviderId
  )!;

  const { data: jobs } = await supabase
    .from("jobs")
    .select(
      "id, short_id, description, image_url, status, price_min, price_max, final_amount, lat, lng, booked_slot, booked_address, booked_notes, completed_at, cities(name, lat, lng)"
    )
    .eq("provider_id", selectedProviderId)
    .order("created_at", { ascending: false });

  const allJobs = jobs || [];
  const allJobIds = allJobs.map((job) => job.id);

  const [
    { data: issuesData },
    { data: eventsData },
    { data: answeredFollowups },
    { data: repeatReminders },
    { data: subscription },
    { data: recentRatings },
    { data: dbNotifications },
    { data: allCategories },
    { data: providerSkills },
    { data: requestHistory },
  ] = await Promise.all([
    allJobIds.length > 0
      ? supabase
          .from("job_issues")
          .select("id, job_id, problem, skill, urgency")
          .in("job_id", allJobIds)
      : Promise.resolve({ data: [] }),
    allJobIds.length > 0
      ? supabase
          .from("agent_events")
          .select("id, job_id, agent, message, status, created_at")
          .in("job_id", allJobIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    allJobIds.length > 0
      ? supabase
          .from("followups")
          .select("id, job_id, response, comment")
          .in("job_id", allJobIds)
          .in("response", ["yes", "no"])
      : Promise.resolve({ data: [] }),
    supabase
      .from("maintenance_reminders")
      .select("id, service, next_due, status, customer_id")
      .eq("provider_id", selectedProviderId)
      .order("next_due"),
    supabase
      .from("subscriptions")
      .select("status, trial_ends_at, current_period_end, amount, plan")
      .eq("provider_id", selectedProviderId)
      .maybeSingle(),
    supabase
      .from("provider_ratings")
      .select("id, customer_name, rating, comment, created_at")
      .eq("provider_id", selectedProviderId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("notifications")
      .select("id, title, message, type, read, created_at")
      .eq("provider_id", selectedProviderId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.from("categories").select("id, name, slug").order("name"),
    supabase
      .from("provider_skills")
      .select("id, category_id, price_per_visit, categories(id, name, slug)")
      .eq("provider_id", selectedProviderId),
    supabase
      .from("job_requests")
      .select("id, job_id, status, decline_reason, offered_at, responded_at, jobs(short_id, description, status)")
      .eq("provider_id", selectedProviderId)
      .order("offered_at", { ascending: false })
      .limit(20),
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

  const eventsByJob = new Map<string, AgentEventItem[]>();
  for (const ev of (eventsData || []) as AgentEventItem[]) {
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
      selectedProvider.lat != null &&
      selectedProvider.lng != null &&
      jobLat != null &&
      jobLng != null
        ? Math.round(
            haversineKm(selectedProvider.lat, selectedProvider.lng, jobLat, jobLng) * 10
          ) / 10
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

  const answeredList = answeredFollowups || [];
  const failedFollowups = answeredList
    .filter((f) => f.response === "no")
    .map((f) => ({ id: f.id, job_id: f.job_id, comment: f.comment }));
  const followupSuccessPct =
    answeredList.length > 0
      ? Math.round(
          (answeredList.filter((f) => f.response === "yes").length /
            answeredList.length) *
            100
        )
      : 100;

  const breakdown = calculateTrustBreakdown({
    rating: Number(selectedProvider.rating || 0),
    avgResponseMins: Number(selectedProvider.avg_response_mins ?? 30),
    repeatCustomerPct: Number(selectedProvider.repeat_customer_pct ?? 0),
    followupSuccessPct,
  });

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

  const monthFormatter = new Intl.DateTimeFormat("en-IN", { month: "short" });
  const monthly = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (5 - index));
    const label = monthFormatter.format(date);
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
      label,
      zerocut: Math.max(earned - 2000 / 6, 0),
      commission: Math.round(earned * 0.75),
    };
  });

  const daysLeft =
    subscription?.status === "trialing" && subscription.trial_ends_at
      ? Math.max(
          0,
          Math.ceil(
            (new Date(subscription.trial_ends_at).getTime() - Date.now()) /
              86400000
          )
        )
      : 0;

  const initialData: DashboardPayload = {
    provider: {
      ...selectedProvider,
      trustBadge: getTrustBadge(selectedProvider.trust_score || 0),
    },
    incomingJobs,
    activeJobs,
    completedJobs,
    subscription: subscription ? { ...subscription, daysLeft } : null,
    earnings: {
      totalEarned,
      thisMonthEarned,
      commissionTaken,
      flatFee: 2000,
      moneyKept: Math.max(commissionTaken - 2000, 0),
      monthly,
    },
    trustBreakdown: {
      rating: Number(selectedProvider.rating || 0),
      avgResponseMins: selectedProvider.avg_response_mins ?? 0,
      repeatCustomerPct: selectedProvider.repeat_customer_pct ?? 0,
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
    providerSkills: (providerSkills || []) as DashboardPayload["providerSkills"],
    requestHistory: (requestHistory || []) as DashboardPayload["requestHistory"],
    failedFollowups,
    alert:
      selectedProvider.flagged || failedFollowups.length > 0
        ? `Follow-up alert: ${failedFollowups.length || 1} customer(s) reported unresolved issues.`
        : null,
    reminders: repeatReminders || [],
  };

  return (
    <ProviderDashboardClient
      providerId={selectedProviderId}
      providerOptions={providerOptions.map((p) => ({ id: p.id, name: p.name }))}
      showSelector={!loggedInProviderId}
      initialData={initialData}
      realtimeUrl={process.env.SUPABASE_URL}
      realtimeKey={process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
    />
  );
}
