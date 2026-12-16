import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { writeAgentEvent } from "@/lib/agentEvents";
import { recalculateProviderTrust } from "@/lib/trustRecalc";

const followupSchema = z.object({
  jobId: z.string().uuid(),
  response: z.enum(["yes", "no"]),
  comment: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = followupSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    const { data: followup, error: followupError } = await supabase
      .from("followups")
      .select("id")
      .eq("job_id", body.jobId)
      .maybeSingle();

    if (followupError || !followup) {
      return NextResponse.json(
        { error: "No follow-up is available for this job" },
        { status: 404 }
      );
    }

    const isYes = body.response === "yes";
    const { error: responseError } = await supabase
      .from("followups")
      .update({
        response: body.response,
        comment: body.comment || null,
        resolved: isYes,
      })
      .eq("id", followup.id);

    if (responseError) {
      return NextResponse.json(
        { error: "Could not save follow-up", details: responseError.message },
        { status: 500 }
      );
    }

    const { data: job } = await supabase
      .from("jobs")
      .select("provider_id, short_id")
      .eq("id", body.jobId)
      .maybeSingle();

    if (!job?.provider_id) {
      await writeAgentEvent(
        supabase,
        body.jobId,
        "followup",
        isYes
          ? "Follow-up agent: customer confirmed issue is fixed"
          : "Follow-up agent: issue not resolved, provider flagged",
        "done"
      );
      return NextResponse.json({
        response: body.response,
        trustBadge: "New",
        trustScore: 0,
        flagged: !isYes,
      });
    }

    const { data: providerBefore } = await supabase
      .from("providers")
      .select("trust_score")
      .eq("id", job.provider_id)
      .maybeSingle();

    const priorTrustScore = Number(providerBefore?.trust_score ?? 0);

    const updated = await recalculateProviderTrust(supabase, job.provider_id, {
      ...(isYes
        ? {}
        : {
            forceDropBelow: priorTrustScore,
            flaggedOverride: true,
            flagReason:
              body.comment ||
              `Issue reported unresolved on ${job.short_id || "completed job"}`,
          }),
    });

    await writeAgentEvent(
      supabase,
      body.jobId,
      "followup",
      isYes
        ? `Follow-up agent: customer confirmed issue is fixed${body.comment ? ` ("${body.comment}")` : ""}`
        : `Follow-up agent: issue not resolved, provider flagged${body.comment ? ` ("${body.comment}")` : ""}`,
      "done"
    );

    if (!isYes) {
      await supabase.from("notifications").insert({
        provider_id: job.provider_id,
        title: "Follow-up alert",
        message: `Customer reported unresolved issue on ${job.short_id || "a recent job"}${body.comment ? `: ${body.comment}` : ""}`,
        type: "alert",
      });
    }

    return NextResponse.json({
      response: body.response,
      comment: body.comment || null,
      trustScore: updated?.trustScore ?? priorTrustScore,
      trustBadge: updated?.trustBadge ?? "New",
      flagged: !isYes,
      alert: !isYes
        ? "Provider flagged: a customer reported the issue is not fixed."
        : null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid follow-up response", details: error.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not process follow-up" },
      { status: 500 }
    );
  }
}
