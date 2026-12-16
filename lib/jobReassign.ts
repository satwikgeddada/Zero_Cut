import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { writeAgentEvent } from "@/lib/agentEvents";
import { haversineKm, normalizeSkill } from "@/lib/geo";

type SupabaseClient = ReturnType<typeof createSupabaseServerClient>;

type CandidateProvider = {
  id: string;
  name: string;
  skills: string[];
  lat: number | null;
  lng: number | null;
  avg_response_mins: number | null;
  trust_score: number | null;
  available: boolean;
  subscription_status: string;
  service_radius_km?: number | null;
};

export async function reassignToNextBestProvider(
  supabase: SupabaseClient,
  jobId: string,
  declinedProviderId: string | null,
  reason: "declined" | "timed_out" = "declined",
  declineReasonText?: string
) {
  const { data: job } = await supabase
    .from("jobs")
    .select("id, city_id, lat, lng, provider_id, declined_providers")
    .eq("id", jobId)
    .maybeSingle();

  if (!job) {
    return { reassigned: false, nextProviderId: null, nextProviderName: null };
  }

  const targetDeclinedId = declinedProviderId || job.provider_id;
  const previousDeclined: string[] = Array.isArray(job.declined_providers)
    ? job.declined_providers
    : [];
  const declinedList = targetDeclinedId
    ? Array.from(new Set([...previousDeclined, targetDeclinedId]))
    : previousDeclined;

  if (targetDeclinedId) {
    await supabase
      .from("job_requests")
      .upsert(
        {
          job_id: jobId,
          provider_id: targetDeclinedId,
          status: "declined",
          decline_reason: declineReasonText || null,
          responded_at: new Date().toISOString(),
        },
        { onConflict: "job_id,provider_id" }
      );
  }

  let customerLat: number | null = job.lat ?? null;
  let customerLng: number | null = job.lng ?? null;
  if ((customerLat == null || customerLng == null) && job.city_id) {
    const { data: city } = await supabase
      .from("cities")
      .select("lat, lng")
      .eq("id", job.city_id)
      .maybeSingle();
    customerLat = customerLat ?? city?.lat ?? null;
    customerLng = customerLng ?? city?.lng ?? null;
  }

  const { data: issues } = await supabase
    .from("job_issues")
    .select("skill")
    .eq("job_id", jobId);

  const requestedSkills = Array.from(
    new Set(
      (issues || [])
        .map((issue) => issue.skill)
        .filter((s): s is string => Boolean(s))
    )
  );

  const { data: allProviders } = await supabase
    .from("providers")
    .select(
      "id, name, skills, lat, lng, avg_response_mins, trust_score, available, subscription_status, service_radius_km"
    )
    .eq("available", true);

  const nonDeclined = ((allProviders || []) as CandidateProvider[]).filter(
    (p) => !declinedList.includes(p.id)
  );

  const providerIds = nonDeclined.map((p) => p.id);
  const { data: subs } =
    providerIds.length > 0
      ? await supabase
          .from("subscriptions")
          .select("provider_id, status, trial_ends_at, current_period_end")
          .in("provider_id", providerIds)
      : { data: [] };

  const subMap = new Map((subs || []).map((s) => [s.provider_id, s]));
  const now = Date.now();

  const eligible = nonDeclined.filter((p) => {
    const sub = subMap.get(p.id);
    if (sub) {
      if (sub.status === "active") {
        return !sub.current_period_end || new Date(sub.current_period_end).getTime() > now;
      }
      if (sub.status === "trialing") {
        return !sub.trial_ends_at || new Date(sub.trial_ends_at).getTime() > now;
      }
      return false;
    }
    return (
      p.subscription_status === "active" || p.subscription_status === "trialing"
    );
  });

  const skillMatched =
    requestedSkills.length > 0
      ? eligible.filter((p) => {
          const skills = (p.skills || []).map(normalizeSkill);
          return requestedSkills.some((req) =>
            skills.includes(normalizeSkill(req))
          );
        })
      : eligible;

  const pool = skillMatched.length > 0 ? skillMatched : eligible;

  const scored = pool
    .map((p) => {
      const distanceKm =
        customerLat != null &&
        customerLng != null &&
        p.lat != null &&
        p.lng != null
          ? haversineKm(customerLat, customerLng, p.lat, p.lng)
          : 15;
      const maxRadius = p.service_radius_km ?? 50;
      const inRadius = distanceKm <= maxRadius ? 1 : 0;
      const distanceScore = 1 - Math.min(distanceKm / 50, 1);
      const trustScore = Math.min(p.trust_score || 0, 100) / 100;
      const responseScore = 1 - Math.min((p.avg_response_mins || 30) / 120, 1);
      const score =
        inRadius * 0.3 +
        distanceScore * 0.35 +
        trustScore * 0.25 +
        responseScore * 0.1;
      return { provider: p, score };
    })
    .sort((a, b) => b.score - a.score);

  const nextBest = scored[0]?.provider || null;

  if (nextBest) {
    await supabase
      .from("jobs")
      .update({
        status: "requested",
        provider_id: nextBest.id,
        declined_providers: declinedList,
      })
      .eq("id", jobId);

    await supabase.from("job_requests").upsert(
      {
        job_id: jobId,
        provider_id: nextBest.id,
        status: "pending",
        offered_at: new Date().toISOString(),
        responded_at: null,
      },
      { onConflict: "job_id,provider_id" }
    );

    await writeAgentEvent(
      supabase,
      jobId,
      "matching",
      reason === "timed_out"
        ? `Matching agent: previous provider did not respond within 10 minutes; auto-offered to next-best provider ${nextBest.name}`
        : `Matching agent: provider declined; auto-offered to next-best provider ${nextBest.name}`,
      "done"
    );

    return {
      reassigned: true,
      nextProviderId: nextBest.id,
      nextProviderName: nextBest.name,
    };
  }

  await supabase
    .from("jobs")
    .update({
      status: "declined",
      provider_id: null,
      declined_providers: declinedList,
    })
    .eq("id", jobId);

  await writeAgentEvent(
    supabase,
    jobId,
    "matching",
    reason === "timed_out"
      ? "Matching agent: request timed out after 10 minutes and no other eligible provider is available"
      : "Matching agent: provider declined and no other eligible provider is available",
    "done"
  );

  return { reassigned: false, nextProviderId: null, nextProviderName: null };
}

const TEN_MINUTES_MS = 10 * 60 * 1000;

export async function processTimedOutJobRequest(
  supabase: SupabaseClient,
  jobId: string
) {
  const { data: job } = await supabase
    .from("jobs")
    .select("id, status, provider_id")
    .eq("id", jobId)
    .maybeSingle();

  if (!job || job.status !== "requested" || !job.provider_id) {
    return null;
  }

  const { data: pendingReq } = await supabase
    .from("job_requests")
    .select("id, offered_at")
    .eq("job_id", jobId)
    .eq("provider_id", job.provider_id)
    .eq("status", "pending")
    .maybeSingle();

  if (!pendingReq?.offered_at) return null;

  const elapsed = Date.now() - new Date(pendingReq.offered_at).getTime();
  if (elapsed >= TEN_MINUTES_MS) {
    return await reassignToNextBestProvider(
      supabase,
      jobId,
      job.provider_id,
      "timed_out"
    );
  }
  return null;
}
