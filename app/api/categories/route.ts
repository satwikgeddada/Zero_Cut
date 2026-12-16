import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id,name,slug")
    .order("name");
  if (error) {
    return NextResponse.json({ error: "Could not load categories" }, { status: 500 });
  }
  return NextResponse.json({ categories: data || [] });
}
