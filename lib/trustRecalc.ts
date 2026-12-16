import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { calculateTrustBreakdown } from "@/lib/trust";

type SupabaseClient = ReturnType<typeof createSupabaseServerClient>;

export async function recalculateProviderTrust(
  supabase: SupabaseClient,
  providerId: string,
  options?: { forceDropBelow?: number; flaggedOverride?: boolean; flagReason?: string }
) {
  const { data: provider } = await supabase
    .from("providers")
    .select(
      "id, rating, avg_response_mins, repeat_customer_pct, trust_score, flagged"
    )
    .eq("id", providerId)
    .maybeSingle();

  if (!provider) return null;

  const [{ data: ratingsRows }, { data: providerJobs }] = await Promise.all([
    supabase
      .from("provider_ratings")
      .select("rating")
      .eq("provider_id", providerId),
    supabase.from("jobs").select("id").eq("provider_id", providerId),
  ]);

  let rating = Number(provider.rating || 0);
  if (ratingsRows && ratingsRows.length > 0) {
    const sum = ratingsRows.reduce((acc, r) => acc + Number(r.rating || 0), 0);
    rating = Math.round((sum / ratingsRows.length) * 10) / 10;
  }

  const jobIds = (providerJobs || []).map((j) => j.id);
  let followupSuccessPct = 100;
  let unresolvedNoCount = 0;

  if (jobIds.length > 0) {
    const { data: followups } = await supabase
      .from("followups")
      .select("response, resolved")
      .in("job_id", jobIds)
      .in("response", ["yes", "no"]);

    const answered = followups || [];
    if (answered.length > 0) {
      const yesCount = answered.filter((f) => f.response === "yes").length;
      unresolvedNoCount = answered.filter((f) => f.response === "no").length;
      followupSuccessPct = Math.round((yesCount / answered.length) * 100);
    }
  }

  const breakdown = calculateTrustBreakdown({
    rating,
    avgResponseMins: Number(provider.avg_response_mins ?? 30),
    repeatCustomerPct: Number(provider.repeat_customer_pct ?? 0),
    followupSuccessPct,
  });

  let trustScore = breakdown.totalScore;
  if (
    typeof options?.forceDropBelow === "number" &&
    options.forceDropBelow > 0
  ) {
    trustScore = Math.min(trustScore, options.forceDropBelow - 1);
  }
  trustScore = Math.max(0, Math.min(trustScore, 100));

  const flagged =
    options?.flaggedOverride !== undefined
      ? options.flaggedOverride
      : unresolvedNoCount > 0;

  const updateFields: Record<string, unknown> = {
    rating,
    trust_score: trustScore,
    flagged,
  };
  if (options?.flagReason !== undefined) {
    updateFields.flag_reason = options.flagReason;
  } else if (!flagged) {
    updateFields.flag_reason = null;
  }

  await supabase.from("providers").update(updateFields).eq("id", providerId);

  return {
    rating,
    trustScore,
    trustBadge: breakdown.badge,
    flagged,
    followupSuccessPct,
    breakdown: {
      ...breakdown,
      totalScore: trustScore,
    },
  };
}
