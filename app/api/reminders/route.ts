import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const customerId = request.nextUrl.searchParams.get("customerId");
  const providerId = request.nextUrl.searchParams.get("providerId");

  let query = supabase
    .from("maintenance_reminders")
    .select("id,customer_id,customer_user_id,service,next_due,status,provider_id")
    .order("next_due");

  if (customerId) query = query.eq("customer_id", customerId);
  if (providerId) query = query.eq("provider_id", providerId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Could not load reminders", details: error.message },
      { status: 500 }
    );
  }
  return NextResponse.json({ reminders: data || [] });
}
