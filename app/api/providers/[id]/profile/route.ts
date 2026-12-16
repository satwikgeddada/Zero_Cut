import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, resolveCity } from "@/lib/supabase/server";

const profileSchema = z.object({
  name: z.string().trim().min(2).optional(),
  phone: z.string().trim().min(5).optional().nullable(),
  cityName: z.string().trim().min(1).optional(),
  bio: z.string().trim().max(1000).optional().nullable(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  lat: z.number().finite().optional().nullable(),
  lng: z.number().finite().optional().nullable(),
  serviceRadiusKm: z.number().int().min(1).max(100).optional(),
  pricePerVisit: z.number().int().min(0).max(100000).optional().nullable(),
  available: z.boolean().optional(),
  photoUrl: z.string().trim().max(2000).optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = profileSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    const cityId = body.cityName
      ? await resolveCity(supabase, body.cityName)
      : undefined;

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.phone !== undefined) updates.phone = body.phone || null;
    if (cityId) updates.city_id = cityId;
    if (body.bio !== undefined) updates.bio = body.bio || null;
    if (body.experienceYears !== undefined) {
      updates.experience_years = body.experienceYears;
    }
    if (body.lat !== undefined) updates.lat = body.lat;
    if (body.lng !== undefined) updates.lng = body.lng;
    if (body.serviceRadiusKm !== undefined) {
      updates.service_radius_km = body.serviceRadiusKm;
    }
    if (body.pricePerVisit !== undefined) {
      updates.price_per_visit = body.pricePerVisit;
    }
    if (body.available !== undefined) updates.available = body.available;
    if (body.photoUrl !== undefined) updates.photo_url = body.photoUrl || null;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No profile fields provided" }, { status: 400 });
    }

    const { data: provider, error } = await supabase
      .from("providers")
      .update(updates)
      .eq("id", params.id)
      .select(
        "id,user_id,name,phone,city_id,bio,experience_years,lat,lng,service_radius_km,price_per_visit,available,photo_url,cities(name)"
      )
      .maybeSingle();

    if (error || !provider) {
      return NextResponse.json(
        {
          error: "Could not save provider profile",
          details: error?.message || "Provider not found",
        },
        { status: error ? 500 : 404 }
      );
    }

    if (provider.user_id && (body.name !== undefined || body.phone !== undefined || cityId)) {
      await supabase
        .from("profiles")
        .update({
          ...(body.name !== undefined ? { full_name: body.name } : {}),
          ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
          ...(cityId ? { city_id: cityId } : {}),
        })
        .eq("id", provider.user_id);
    }

    return NextResponse.json({ provider });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid profile details", details: error.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not update provider profile" },
      { status: 500 }
    );
  }
}
