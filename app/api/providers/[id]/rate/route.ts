import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recalculateProviderTrust } from "@/lib/trustRecalc";

const rateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
  customerName: z.string().trim().min(1).max(80).optional(),
  jobId: z.string().uuid().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = rateSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    const { error: insertError } = await supabase
      .from("provider_ratings")
      .insert({
        provider_id: params.id,
        job_id: body.jobId || null,
        customer_name: body.customerName || "Homeowner",
        rating: body.rating,
        comment: body.comment || null,
      });

    if (insertError) {
      return NextResponse.json(
        { error: "Could not save rating", details: insertError.message },
        { status: 500 }
      );
    }

    const updated = await recalculateProviderTrust(supabase, params.id);
    if (!updated) {
      return NextResponse.json(
        { error: "Provider not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid rating details", details: error.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not submit rating" },
      { status: 500 }
    );
  }
}
