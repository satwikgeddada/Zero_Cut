import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createSupabaseServerClient();
  const tables = ["cities", "categories", "providers", "jobs"] as const;
  const counts: Record<string, number | null> = {};

  try {
    for (const table of tables) {
      const { error: tableError } = await supabase
        .from(table)
        .select("id")
        .limit(1);

      if (tableError) {
        return NextResponse.json(
          {
            supabaseConnected: false,
            counts,
            llmKeySet: Boolean(process.env.OPENAI_API_KEY),
            error: {
              table,
              code: tableError.code,
              message: tableError.message,
              details: tableError.details,
              hint: tableError.hint,
            },
          },
          { status: 503 }
        );
      }

      const { count, error } = await supabase
        .from(table)
        .select("id", { count: "exact", head: true });

      if (error) {
        return NextResponse.json(
          {
            supabaseConnected: false,
            counts,
            llmKeySet: Boolean(process.env.OPENAI_API_KEY),
            error: {
              table,
              code: error.code,
              message: error.message,
              details: error.details,
              hint: error.hint,
            },
          },
          { status: 503 }
        );
      }
      counts[table] = count ?? 0;
    }

    return NextResponse.json({
      supabaseConnected: true,
      counts,
      llmKeySet: Boolean(process.env.OPENAI_API_KEY),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        supabaseConnected: false,
        counts,
        llmKeySet: Boolean(process.env.OPENAI_API_KEY),
        error: { message },
      },
      { status: 503 }
    );
  }
}
