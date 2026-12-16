import type { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseClient = ReturnType<typeof createSupabaseServerClient>;

export type AgentName = "diagnosis" | "pricing" | "matching" | "scheduling" | "followup";

export async function writeAgentEvent(
  supabase: SupabaseClient,
  jobId: string,
  agent: AgentName,
  message: string,
  status: "running" | "done" | "error" = "done"
) {
  try {
    await supabase.from("agent_events").insert({ job_id: jobId, agent, message, status });
  } catch {
    // Best-effort; never block the main flow on event logging.
  }
}
