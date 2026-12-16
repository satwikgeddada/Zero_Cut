import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchServiceCatalog } from "@/lib/serviceCatalog";

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams.get("q") || "";
    const category = request.nextUrl.searchParams.get("category") || "";
    const supabase = createSupabaseServerClient();

    const { items, error } = await fetchServiceCatalog(supabase, { q, category });
    if (error) {
      return NextResponse.json(
        { error: error.message, code: error.code || null },
        { status: 500 }
      );
    }

    return NextResponse.json({ items, total: items.length });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Could not load service catalog",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
