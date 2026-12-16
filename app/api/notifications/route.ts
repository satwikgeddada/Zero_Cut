import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  const providerId = request.nextUrl.searchParams.get("providerId");
  const customerId = request.nextUrl.searchParams.get("customerId");
  const userId = request.nextUrl.searchParams.get("userId");

  let query = supabase
    .from("notifications")
    .select("id, user_id, customer_id, provider_id, title, message, type, read, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  if (providerId) query = query.eq("provider_id", providerId);
  if (customerId) query = query.eq("customer_id", customerId);
  if (userId) query = query.eq("user_id", userId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { error: "Could not load notifications", details: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ notifications: data || [] });
}

const patchSchema = z.object({
  id: z.string().uuid().optional(),
  providerId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  markAllRead: z.boolean().optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const body = patchSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    if (body.id) {
      await supabase
        .from("notifications")
        .update({ read: true })
        .eq("id", body.id);
    } else if (body.markAllRead) {
      let query = supabase.from("notifications").update({ read: true });
      if (body.providerId) query = query.eq("provider_id", body.providerId);
      if (body.customerId) query = query.eq("customer_id", body.customerId);
      await query;
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Could not update notifications" },
      { status: 500 }
    );
  }
}
