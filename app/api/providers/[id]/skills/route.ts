import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const skillsSchema = z.object({
  skills: z
    .array(
      z.object({
        categoryId: z.string().uuid(),
        pricePerVisit: z.number().int().min(0).max(100000).optional().nullable(),
      })
    )
    .min(1),
});

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = skillsSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    const categoryIds = Array.from(new Set(body.skills.map((s) => s.categoryId)));
    const { data: categories, error: catError } = await supabase
      .from("categories")
      .select("id, name, slug")
      .in("id", categoryIds);

    if (catError || !categories || categories.length === 0) {
      return NextResponse.json(
        { error: "Invalid categories selected", details: catError?.message },
        { status: 400 }
      );
    }

    const slugById = new Map(categories.map((c) => [c.id, c.slug]));
    const skillSlugs = categoryIds
      .map((id) => slugById.get(id))
      .filter((s): s is string => Boolean(s));

    await supabase
      .from("provider_skills")
      .delete()
      .eq("provider_id", params.id);

    const insertRows = body.skills
      .filter((s) => slugById.has(s.categoryId))
      .map((s) => ({
        provider_id: params.id,
        category_id: s.categoryId,
        price_per_visit: s.pricePerVisit ?? null,
      }));

    const { data: savedSkills, error: insertError } = await supabase
      .from("provider_skills")
      .insert(insertRows)
      .select("id, category_id, price_per_visit, categories(id, name, slug)");

    if (insertError) {
      return NextResponse.json(
        { error: "Could not save skills", details: insertError.message },
        { status: 500 }
      );
    }

    const { error: providerUpdateError } = await supabase
      .from("providers")
      .update({ skills: skillSlugs })
      .eq("id", params.id);

    if (providerUpdateError) {
      return NextResponse.json(
        { error: "Could not sync provider skills", details: providerUpdateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      skills: skillSlugs,
      providerSkills: savedSkills || [],
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Select at least one skill", details: error.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not update skills" },
      { status: 500 }
    );
  }
}
