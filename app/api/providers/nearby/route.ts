import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ensureDemoSeed } from "@/lib/demoSeed";
import { haversineKm, normalizeSkill, trustBadge } from "@/lib/geo";

type ProviderDbRow = {
  id: string;
  name: string;
  user_id?: string | null;
  skills: string[];
  bio?: string | null;
  experience_years?: number | null;
  photo_url?: string | null;
  lat: number | null;
  lng: number | null;
  rating: number;
  avg_response_mins: number | null;
  trust_score: number | null;
  available: boolean;
  subscription_status: string;
  service_radius_km?: number | null;
  price_per_visit?: number | null;
};

type SubscriptionDbRow = {
  provider_id: string;
  status: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
};

const EXPANSION_RADII_KM = [10, 25, 50] as const;

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const rawLat = params.get("lat");
    const rawLng = params.get("lng");
    const skillParam = params.get("skill")?.trim() || "";
    const rawRadius = params.get("radius");

    const lat = rawLat !== null ? Number(rawLat) : NaN;
    const lng = rawLng !== null ? Number(rawLng) : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json(
        { error: "Valid numeric lat and lng query parameters are required" },
        { status: 400 }
      );
    }

    const parsedRadius = rawRadius !== null ? Number(rawRadius) : 5;
    if (!Number.isFinite(parsedRadius) || parsedRadius <= 0) {
      return NextResponse.json(
        { error: "radius must be a positive number" },
        { status: 400 }
      );
    }
    const requestedRadius = parsedRadius;

    const supabase = createSupabaseServerClient();
    await ensureDemoSeed(supabase);

    const { data, error } = await supabase
      .from("providers")
      .select(
        "id, name, user_id, skills, bio, experience_years, photo_url, lat, lng, rating, avg_response_mins, trust_score, available, subscription_status, service_radius_km, price_per_visit"
      )
      .eq("available", true);

    if (error) {
      return NextResponse.json(
        { error: "Could not load providers", details: error.message },
        { status: 500 }
      );
    }

    const availableProviders = (data || []) as ProviderDbRow[];
    const providerIds = availableProviders.map((p) => p.id);

    const [subRes, skillRes, ratingsRes] = await Promise.all([
      providerIds.length > 0
        ? supabase
            .from("subscriptions")
            .select("provider_id, status, trial_ends_at, current_period_end")
            .in("provider_id", providerIds)
        : Promise.resolve({ data: [] }),
      providerIds.length > 0
        ? supabase
            .from("provider_skills")
            .select("provider_id, price_per_visit, categories(name, slug)")
            .in("provider_id", providerIds)
        : Promise.resolve({ data: [] }),
      providerIds.length > 0
        ? supabase
            .from("provider_ratings")
            .select("provider_id, customer_name, rating, comment, created_at")
            .in("provider_id", providerIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const subscriptions = (subRes.data || []) as SubscriptionDbRow[];
    const subByProviderId = new Map(
      subscriptions.map((sub) => [sub.provider_id, sub])
    );

    const skillPricesByProvider = new Map<
      string,
      Array<{ slug: string; name: string; pricePerVisit: number | null }>
    >();
    for (const row of skillRes.data || []) {
      const catRel = row.categories as
        | { name: string; slug: string }[]
        | { name: string; slug: string }
        | null
        | undefined;
      const cat = Array.isArray(catRel) ? catRel[0] : catRel;
      if (!cat) continue;
      const arr = skillPricesByProvider.get(row.provider_id) || [];
      arr.push({
        slug: cat.slug,
        name: cat.name,
        pricePerVisit: row.price_per_visit ?? null,
      });
      skillPricesByProvider.set(row.provider_id, arr);
    }

    const reviewsByProvider = new Map<
      string,
      Array<{
        customer_name: string;
        rating: number;
        comment?: string | null;
        created_at: string;
      }>
    >();
    for (const rev of ratingsRes.data || []) {
      const arr = reviewsByProvider.get(rev.provider_id) || [];
      arr.push({
        customer_name: rev.customer_name,
        rating: rev.rating,
        comment: rev.comment,
        created_at: rev.created_at,
      });
      reviewsByProvider.set(rev.provider_id, arr);
    }

    const now = Date.now();
    const requestedSkillNormalized = skillParam
      ? normalizeSkill(skillParam)
      : "";

    const candidates = availableProviders
      .filter((provider) => {
        if (provider.lat == null || provider.lng == null) return false;

        const sub = subByProviderId.get(provider.id);
        if (sub) {
          if (sub.status === "active") {
            if (
              sub.current_period_end &&
              new Date(sub.current_period_end).getTime() <= now
            ) {
              return false;
            }
          } else if (sub.status === "trialing") {
            if (
              sub.trial_ends_at &&
              new Date(sub.trial_ends_at).getTime() <= now
            ) {
              return false;
            }
          } else {
            return false;
          }
        } else {
          if (
            provider.subscription_status !== "active" &&
            provider.subscription_status !== "trialing"
          ) {
            return false;
          }
        }

        if (requestedSkillNormalized) {
          const providerSkills = (provider.skills || []).map(normalizeSkill);
          if (!providerSkills.includes(requestedSkillNormalized)) {
            return false;
          }
        }

        return true;
      })
      .map((provider) => {
        const distanceKm = haversineKm(
          lat,
          lng,
          provider.lat as number,
          provider.lng as number
        );
        const providerRadiusKm = provider.service_radius_km ?? 50;
        const responseMins = provider.avg_response_mins ?? 20;
        const etaMinutes = Math.round((distanceKm / 25) * 60 + responseMins);
        const score = provider.trust_score ?? 0;
        const allReviews = reviewsByProvider.get(provider.id) || [];

        return {
          id: provider.id,
          name: provider.name,
          bio: provider.bio || null,
          experienceYears: provider.experience_years ?? 1,
          photoUrl: provider.photo_url || null,
          skills: provider.skills || [],
          skillPrices: skillPricesByProvider.get(provider.id) || [],
          lat: provider.lat as number,
          lng: provider.lng as number,
          distanceKm: Math.round(distanceKm * 10) / 10,
          rawDistanceKm: distanceKm,
          etaMinutes,
          rating: Number(provider.rating || 0),
          reviewCount: allReviews.length,
          recentReviews: allReviews.slice(0, 3),
          trustScore: score,
          trustBadge: trustBadge(score),
          pricePerVisit: provider.price_per_visit ?? null,
          serviceRadiusKm: providerRadiusKm,
        };
      })
      .filter((provider) => provider.rawDistanceKm <= provider.serviceRadiusKm)
      .sort((a, b) => a.rawDistanceKm - b.rawDistanceKm);

    let usedRadius = requestedRadius;
    let expanded = false;
    let matched = candidates.filter(
      (provider) => provider.rawDistanceKm <= requestedRadius
    );

    if (matched.length === 0) {
      const steps = EXPANSION_RADII_KM.filter((r) => r > requestedRadius);
      for (const nextRadius of steps) {
        const nextMatches = candidates.filter(
          (provider) => provider.rawDistanceKm <= nextRadius
        );
        usedRadius = nextRadius;
        expanded = true;
        if (nextMatches.length > 0) {
          matched = nextMatches;
          break;
        }
      }
    }

    const providers = matched.map(({ rawDistanceKm: _raw, ...rest }) => rest);
    const message =
      expanded && providers.length > 0
        ? `No providers found within ${requestedRadius} km. Auto-expanded search radius to ${usedRadius} km.`
        : expanded && providers.length === 0
          ? `No providers found within ${usedRadius} km.`
          : null;

    return NextResponse.json({
      providers,
      requestedRadius,
      usedRadius,
      expanded,
      message,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Could not find nearby providers",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
