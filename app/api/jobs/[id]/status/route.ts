import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSupabaseServerClient,
  resolveCity,
} from "@/lib/supabase/server";
import { writeAgentEvent } from "@/lib/agentEvents";
import {
  processTimedOutJobRequest,
  reassignToNextBestProvider,
} from "@/lib/jobReassign";

const statusSchema = z.object({
  status: z.enum([
    "diagnosed",
    "matched",
    "requested",
    "accepted",
    "on_the_way",
    "in_progress",
    "completed",
    "closed",
    "cancelled",
    "declined",
  ]),
  providerId: z.string().uuid().optional(),
  cityName: z.string().trim().min(1).optional(),
  finalAmount: z.number().int().nonnegative().optional(),
  bookedSlot: z.string().trim().optional(),
  bookedAddress: z.string().trim().optional(),
  bookedNotes: z.string().trim().optional(),
  declineReason: z.string().trim().max(500).optional(),
});

const STATE_ORDER = [
  "draft",
  "diagnosed",
  "matched",
  "requested",
  "accepted",
  "on_the_way",
  "in_progress",
  "completed",
  "closed",
] as const;

function stateRank(status: string) {
  if (status === "pending") return 0;
  return STATE_ORDER.indexOf(status as (typeof STATE_ORDER)[number]);
}

// Strict step-by-step state machine transitions
const allowedTransitions: Record<string, string[]> = {
  pending:     ["diagnosed", "closed", "cancelled"],
  draft:       ["diagnosed", "closed", "cancelled"],
  diagnosed:   ["matched", "closed", "cancelled"],
  matched:     ["requested", "closed", "cancelled"],
  requested:   ["accepted", "declined", "cancelled"],
  accepted:    ["on_the_way", "cancelled"],
  on_the_way:  ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed:   ["closed"],
  closed:      [],
  cancelled:   [],
  declined:    ["matched", "requested", "cancelled"],
};

async function updateJobStatus(request: NextRequest, jobId: string) {
  const body = statusSchema.parse(await request.json());
  const supabase = createSupabaseServerClient();

  const { data: job, error: jobError } = await supabase
    .from("jobs")
    .select("id, status, provider_id")
    .eq("id", jobId)
    .maybeSingle();

  if (jobError) {
    return NextResponse.json(
      { error: "Could not load job", details: jobError.message },
      { status: 500 }
    );
  }
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  // Idempotent handling: same status or requesting "matched" when already at/past "matched"
  const currentRank = stateRank(job.status);
  const matchedRank = stateRank("matched");
  if (
    job.status === body.status ||
    (body.status === "matched" && currentRank >= matchedRank)
  ) {
    const { data: currentJob } = await supabase
      .from("jobs")
      .select("id,status,provider_id,final_amount,completed_at")
      .eq("id", jobId)
      .maybeSingle();
    return NextResponse.json({
      ...(currentJob || { id: jobId, status: job.status, provider_id: job.provider_id }),
      idempotent: true,
    });
  }

  const allowedForCurrent = allowedTransitions[job.status] || [];
  const isDiagnosedBookingWithProvider =
    job.status === "diagnosed" &&
    body.status === "requested" &&
    Boolean(body.providerId || job.provider_id);

  if (!allowedForCurrent.includes(body.status) && !isDiagnosedBookingWithProvider) {
    return NextResponse.json(
      {
        error: `Invalid status jump from "${job.status}" to "${body.status}"`,
        from: job.status,
        to: body.status,
        allowed: allowedForCurrent,
      },
      { status: 400 }
    );
  }

  // "requested" requires a provider — enforce firmly.
  if (body.status === "requested" && !body.providerId && !job.provider_id) {
    return NextResponse.json(
      {
        error: "A providerId is required to move a job to requested",
        from: job.status,
        to: "requested",
      },
      { status: 400 }
    );
  }

  // Handle provider decline: auto-offer next best provider and log matching event.
  if (body.status === "declined") {
    const reassignment = await reassignToNextBestProvider(
      supabase,
      jobId,
      body.providerId || job.provider_id,
      "declined",
      body.declineReason
    );

    const { data: updatedAfterDecline } = await supabase
      .from("jobs")
      .select(
        "id,short_id,status,provider_id,final_amount,completed_at,booked_slot,booked_address,booked_notes,declined_providers"
      )
      .eq("id", jobId)
      .maybeSingle();

    return NextResponse.json({
      ...(updatedAfterDecline || { id: jobId, status: "declined" }),
      reassignment,
    });
  }

  const updates: Record<string, unknown> = { status: body.status };

  if (body.providerId) updates.provider_id = body.providerId;
  if (body.finalAmount != null) updates.final_amount = body.finalAmount;
  if (body.status === "completed") updates.completed_at = new Date().toISOString();
  if (body.bookedSlot) updates.booked_slot = body.bookedSlot;
  if (body.bookedAddress) updates.booked_address = body.bookedAddress;
  if (body.bookedNotes) updates.booked_notes = body.bookedNotes;
  if (body.cityName) {
    const resolvedCityId = await resolveCity(supabase, body.cityName);
    if (resolvedCityId) updates.city_id = resolvedCityId;
  }

  let { error } = await supabase.from("jobs").update(updates).eq("id", jobId);

  if (
    error &&
    (error.code === "PGRST204" || error.code === "42703") &&
    error.message?.includes("booked_")
  ) {
    console.warn(
      "[jobs/status] booked_* columns missing in Supabase; retrying update without booking metadata:",
      error.message
    );
    const { booked_slot: _s, booked_address: _a, booked_notes: _n, ...coreUpdates } =
      updates;
    const retry = await supabase.from("jobs").update(coreUpdates).eq("id", jobId);
    error = retry.error;
  }

  if (error) {
    console.error("[jobs/status] update failed:", {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
    });
    return NextResponse.json(
      { error: "Could not update job", details: error.message, code: error.code },
      { status: 500 }
    );
  }

  if (body.status === "requested" && (body.providerId || job.provider_id)) {
    const offeredProvider = body.providerId || job.provider_id;
    await supabase.from("job_requests").upsert(
      {
        job_id: jobId,
        provider_id: offeredProvider,
        status: "pending",
        offered_at: new Date().toISOString(),
        responded_at: null,
      },
      { onConflict: "job_id,provider_id" }
    );
    await writeAgentEvent(
      supabase,
      jobId,
      "scheduling",
      `Scheduling agent: booking requested${body.bookedSlot ? ` for ${body.bookedSlot}` : ""}`,
      "done"
    );
  }

  if (body.status === "accepted") {
    await supabase
      .from("job_requests")
      .update({ status: "accepted", responded_at: new Date().toISOString() })
      .eq("job_id", jobId)
      .eq("status", "pending");
    await writeAgentEvent(
      supabase,
      jobId,
      "scheduling",
      "Scheduling agent: provider accepted the request",
      "done"
    );
  }

  if (body.status === "on_the_way") {
    await writeAgentEvent(
      supabase,
      jobId,
      "scheduling",
      "Scheduling agent: provider is on the way",
      "done"
    );
  }

  if (body.status === "in_progress") {
    await writeAgentEvent(
      supabase,
      jobId,
      "scheduling",
      "Scheduling agent: provider started work",
      "done"
    );
  }

  if (body.status === "completed") {
    const { data: existingFollowup } = await supabase
      .from("followups")
      .select("id")
      .eq("job_id", jobId)
      .limit(1)
      .maybeSingle();

    if (!existingFollowup) {
      await supabase.from("followups").insert({
        job_id: jobId,
        due_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        resolved: false,
        response: null,
      });
    }

    const { data: completedJob } = await supabase
      .from("jobs")
      .select("customer_id, customer_user_id, provider_id, description")
      .eq("id", jobId)
      .maybeSingle();

    const { data: issues } = await supabase
      .from("job_issues")
      .select("problem, skill")
      .eq("job_id", jobId);

    const serviceText = [
      completedJob?.description || "",
      ...(issues || []).map((issue) =>
        `${issue.problem || ""} ${issue.skill || ""}`
      ),
    ]
      .join(" ")
      .toLowerCase();

    let service:
      | "AC service"
      | "Pest control"
      | "Water purifier"
      | "Deep cleaning"
      | null = null;
    let months = 0;

    if (
      serviceText.includes("ac service") ||
      serviceText.includes("ac repair") ||
      serviceText.includes("ac not cooling") ||
      serviceText.includes("ac gas") ||
      serviceText.includes("air conditioner")
    ) {
      service = "AC service";
      months = 6;
    } else if (
      serviceText.includes("pest") ||
      serviceText.includes("cockroach") ||
      serviceText.includes("termite") ||
      serviceText.includes("bed bug") ||
      serviceText.includes("mosquito")
    ) {
      service = "Pest control";
      months = 3;
    } else if (
      serviceText.includes("water purifier") ||
      serviceText.includes("ro service") ||
      serviceText.includes("ro filter")
    ) {
      service = "Water purifier";
      months = 6;
    } else if (
      serviceText.includes("deep cleaning") ||
      serviceText.includes("sofa shampooing") ||
      serviceText.includes("cleaning")
    ) {
      service = "Deep cleaning";
      months = 3;
    }

    if (service && (completedJob?.customer_id || completedJob?.customer_user_id)) {
      const nextDue = new Date();
      nextDue.setMonth(nextDue.getMonth() + months);

      let existingQuery = supabase
        .from("maintenance_reminders")
        .select("id")
        .eq("service", service)
        .limit(1);
      if (completedJob.customer_id) {
        existingQuery = existingQuery.eq("customer_id", completedJob.customer_id);
      } else if (completedJob.customer_user_id) {
        existingQuery = existingQuery.eq(
          "customer_user_id",
          completedJob.customer_user_id
        );
      }
      const { data: existingReminder } = await existingQuery.maybeSingle();

      if (!existingReminder && completedJob.customer_id) {
        await supabase.from("maintenance_reminders").insert({
          customer_id: completedJob.customer_id,
          customer_user_id: completedJob.customer_user_id || null,
          service,
          next_due: nextDue.toISOString(),
          status: "scheduled",
          provider_id: completedJob.provider_id,
        });
      } else if (existingReminder) {
        await supabase
          .from("maintenance_reminders")
          .update({
            provider_id: completedJob.provider_id,
            customer_user_id: completedJob.customer_user_id || null,
            next_due: nextDue.toISOString(),
            status: "scheduled",
          })
          .eq("id", existingReminder.id);
      }
    }

    await writeAgentEvent(
      supabase,
      jobId,
      "followup",
      `Follow-up agent: job completed${body.finalAmount != null ? ` (₹${body.finalAmount.toLocaleString("en-IN")})` : ""}; scheduled 7-day follow-up${service ? ` and ${service} reminder` : ""}`,
      "done"
    );
  }

  const { data: updatedJob } = await supabase
    .from("jobs")
    .select(
      "id,short_id,status,provider_id,final_amount,completed_at,booked_slot,booked_address,booked_notes"
    )
    .eq("id", jobId)
    .maybeSingle();

  return NextResponse.json(updatedJob || { id: jobId, status: body.status });
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    return await updateJobStatus(request, params.id);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid status", details: error.flatten() },
        { status: 400 }
      );
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Could not update job" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    return await updateJobStatus(request, params.id);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid status", details: error.flatten() },
        { status: 400 }
      );
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Could not update job" },
      { status: 500 }
    );
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createSupabaseServerClient();
    await processTimedOutJobRequest(supabase, params.id);

    const { data, error } = await supabase
      .from("jobs")
      .select(
        "id,short_id,customer_id,city_id,description,status,provider_id,price_min,price_max,final_amount,created_at,completed_at,booked_slot,booked_address,booked_notes"
      )
      .eq("id", params.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Could not load job", details: error.message },
        { status: 500 }
      );
    }
    if (!data) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Could not load job" },
      { status: 500 }
    );
  }
}
