import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSupabaseServerClient,
  resolveCity,
} from "@/lib/supabase/server";

const onboardingSchema = z.object({
  name: z.string().trim().min(2),
  phone: z.string().trim().min(7),
  cityName: z.string().trim().min(1),
  skills: z.array(z.string()).min(1),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
  serviceRadiusKm: z.number().int().min(1).max(100),
  pricePerVisit: z.number().int().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const body = onboardingSchema.parse(await request.json());
    const accessToken = request.cookies.get("zerocut_access")?.value;
    if (!accessToken) {
      return NextResponse.json({ error: "Please log in" }, { status: 401 });
    }

    const supabase = createSupabaseServerClient();
    const { data: auth } = await supabase.auth.getUser(accessToken);
    if (!auth.user) {
      return NextResponse.json({ error: "Session expired" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", auth.user.id)
      .maybeSingle();
    if (profile?.role !== "provider") {
      return NextResponse.json(
        { error: "Only service providers can onboard" },
        { status: 403 }
      );
    }

    const cityId = await resolveCity(supabase, body.cityName);
    if (!cityId) {
      return NextResponse.json({ error: "Could not resolve city" }, { status: 500 });
    }

    await supabase
      .from("profiles")
      .update({
        full_name: body.name,
        phone: body.phone,
        city_id: cityId,
      })
      .eq("id", auth.user.id);

    const providerPayload = {
      user_id: auth.user.id,
      name: body.name,
      phone: body.phone,
      city_id: cityId,
      skills: body.skills,
      lat: body.lat ?? null,
      lng: body.lng ?? null,
      service_radius_km: body.serviceRadiusKm,
      price_per_visit: body.pricePerVisit,
      available: true,
      subscription_status: "active",
    };

    const { data: existingProvider } = await supabase
      .from("providers")
      .select("id")
      .eq("user_id", auth.user.id)
      .maybeSingle();

    const { data: provider, error } = existingProvider?.id
      ? await supabase
          .from("providers")
          .update(providerPayload)
          .eq("id", existingProvider.id)
          .select("id")
          .maybeSingle()
      : await supabase
          .from("providers")
          .insert(providerPayload)
          .select("id")
          .maybeSingle();

    if (error || !provider) {
      return NextResponse.json(
        { error: "Could not save provider onboarding", details: error?.message },
        { status: 500 }
      );
    }

    await supabase.from("subscriptions").upsert(
      {
        provider_id: provider.id,
        plan: "monthly",
        status: "trialing",
        trial_ends_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        current_period_end: null,
        amount: 2000,
      },
      { onConflict: "provider_id" }
    );

    return NextResponse.json({ providerId: provider.id, status: "trialing" });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid onboarding details", details: error.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not complete onboarding" },
      { status: 500 }
    );
  }
}
