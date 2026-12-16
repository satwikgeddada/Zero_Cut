import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cities")
    .select("id,name")
    .order("name");
  if (error) {
    return NextResponse.json({ error: "Could not load cities" }, { status: 500 });
  }
  return NextResponse.json({ cities: data || [] });
}
