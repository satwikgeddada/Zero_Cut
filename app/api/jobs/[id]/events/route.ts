import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createSupabaseServerClient();
    const { data, error } = await supabase
      .from("agent_events")
      .select("id, job_id, agent, message, status, created_at")
      .eq("job_id", params.id)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: "Could not load agent events", details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ events: data || [] });
  } catch {
    return NextResponse.json(
      { error: "Could not load agent events" },
      { status: 500 }
    );
  }
}
