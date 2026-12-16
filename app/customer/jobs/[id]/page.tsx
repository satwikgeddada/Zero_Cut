import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  fetchServiceCatalog,
  matchCatalogItemForIssue,
} from "@/lib/serviceCatalog";
import type { AgentEventItem } from "@/components/jobs/AgentTimeline";
import { CustomerJobFlow, type FlowIssue } from "./CustomerJobFlow";

export const dynamic = "force-dynamic";

type JobIssueRow = {
  id: string;
  problem: string;
  skill: string;
  urgency: "low" | "medium" | "high";
  diy_possible: boolean;
  diy_steps: string[];
  price_min: number;
  price_max: number;
  labour: number;
  materials: number;
};

export default async function CustomerJobPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { providerId?: string };
}) {
  const supabase = createSupabaseServerClient();
  const [{ data: job }, { items: catalogItems }, { data: issues }, { data: events }] =
    await Promise.all([
      supabase
        .from("jobs")
        .select(
          "id, short_id, description, status, price_min, price_max, final_amount, customer_id, provider_id, lat, lng, booked_slot, booked_address, booked_notes, cities(name), providers(name)"
        )
        .eq("id", params.id)
        .maybeSingle(),
      fetchServiceCatalog(supabase),
      supabase
        .from("job_issues")
        .select(
          "id, problem, skill, urgency, diy_possible, diy_steps, price_min, price_max, labour, materials"
        )
        .eq("job_id", params.id),
      supabase
        .from("agent_events")
        .select("id, job_id, agent, message, status, created_at")
        .eq("job_id", params.id)
        .order("created_at", { ascending: true }),
    ]);

  let preferredProviderName: string | null = null;
  const preferredProviderId = !job?.provider_id ? searchParams?.providerId || null : null;
  if (preferredProviderId) {
    const { data: prefProv } = await supabase
      .from("providers")
      .select("name")
      .eq("id", preferredProviderId)
      .maybeSingle();
    preferredProviderName = prefProv?.name || null;
  }

  const { data: reminders } = job?.customer_id
    ? await supabase
        .from("maintenance_reminders")
        .select("id, service, next_due, provider_id")
        .eq("customer_id", job.customer_id)
        .order("next_due")
    : { data: [] };

  const diagnosisIssues = (issues || []) as JobIssueRow[];
  const flowIssues: FlowIssue[] = diagnosisIssues.map((issue) => {
    const matched = matchCatalogItemForIssue(
      catalogItems,
      issue.problem,
      issue.skill,
      job?.description
    );
    return {
      ...issue,
      catalogRef: matched
        ? {
            problem_name: matched.problem_name,
            typical_min: matched.typical_min,
            typical_max: matched.typical_max,
            avg_duration_mins: matched.avg_duration_mins,
          }
        : null,
    };
  });

  const cityRelations = job?.cities as
    | { name: string }[]
    | { name: string }
    | null
    | undefined;
  const cityName = Array.isArray(cityRelations)
    ? cityRelations[0]?.name
    : cityRelations?.name;

  const providerRelations = job?.providers as
    | { name: string }[]
    | { name: string }
    | null
    | undefined;
  const providerName = Array.isArray(providerRelations)
    ? providerRelations[0]?.name
    : providerRelations?.name;

  const shortJobNumber =
    job?.short_id || `ZC-${params.id.slice(0, 4).toUpperCase()}`;

  const statusLabel = (job?.status || "diagnosed").replace(/_/g, " ");

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge>{statusLabel}</Badge>
          <h1 className="mt-3 text-3xl font-black">Job {shortJobNumber}</h1>
        </div>
        {job?.price_min != null && job?.price_max != null && (
          <Badge tone="gray">
            Fair estimate: ₹{job.price_min.toLocaleString("en-IN")}–₹
            {job.price_max.toLocaleString("en-IN")}
          </Badge>
        )}
      </div>

      <CustomerJobFlow
        jobId={params.id}
        initialStatus={job?.status || "diagnosed"}
        finalAmount={job?.final_amount ?? null}
        priceMin={job?.price_min ?? null}
        priceMax={job?.price_max ?? null}
        cityName={cityName}
        lat={job?.lat ?? undefined}
        lng={job?.lng ?? undefined}
        initialProviderId={job?.provider_id || preferredProviderId}
        initialProviderName={providerName || preferredProviderName}
        bookedSlot={job?.booked_slot}
        bookedAddress={job?.booked_address}
        bookedNotes={job?.booked_notes}
        issues={flowIssues}
        initialEvents={(events || []) as AgentEventItem[]}
        realtimeUrl={process.env.SUPABASE_URL}
        realtimeKey={process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}
      />

      {(reminders || []).length > 0 && (
        <Card className="mt-6 p-5">
          <h2 className="text-xl font-black">Upcoming services</h2>
          <div className="mt-4 space-y-3">
            {(reminders || []).map((reminder) => (
              <div
                key={reminder.id}
                className="flex flex-col gap-3 rounded-xl bg-cream p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-bold">{reminder.service}</p>
                  <p className="mt-1 text-sm text-ink/60">
                    Due{" "}
                    {new Date(reminder.next_due).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <LinkButton
                  href={`/customer/new?service=${encodeURIComponent(
                    reminder.service
                  )}${reminder.provider_id ? `&providerId=${reminder.provider_id}` : ""}`}
                  variant="secondary"
                  className="shrink-0"
                >
                  Send reminder now
                </LinkButton>
              </div>
            ))}
          </div>
        </Card>
      )}

      <p className="mt-6 text-xs text-ink/50">
        Prices are estimates and may vary based on the final inspection.
      </p>
    </main>
  );
}
