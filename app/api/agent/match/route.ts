import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSupabaseServerClient,
  resolveCity,
} from "@/lib/supabase/server";
import { ensureDemoSeed } from "@/lib/demoSeed";
import { writeAgentEvent } from "@/lib/agentEvents";

const issueSchema = z.object({
  skill: z.string().min(1),
  price_min: z.number().int().nonnegative(),
  price_max: z.number().int().nonnegative(),
});

const matchSchema = z.object({
  jobId: z.string().uuid().optional(),
  issues: z.array(issueSchema).min(1),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
  cityName: z.string().trim().min(1).optional(),
});

type ProviderRow = {
  id: string;
  name: string;
  user_id?: string | null;
  city_id: string;
  skills: string[];
  lat: number;
  lng: number;
  rating: number;
  avg_response_mins: number;
  repeat_customer_pct: number;
  trust_score: number;
  available: boolean;
  subscription_status: string;
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const earthRadiusKm = 6371;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latDifference = toRadians(lat2 - lat1);
  const lngDifference = toRadians(lng2 - lng1);
  const latA = toRadians(lat1);
  const latB = toRadians(lat2);

  const a =
    Math.sin(latDifference / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(lngDifference / 2) ** 2;

  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function simulatedDistance(providerId: string) {
  const hash = providerId
    .split("")
    .reduce((total, character) => total + character.charCodeAt(0), 0);
  return 1 + (hash % 8);
}

function trustBadge(trustScore: number) {
  if (trustScore >= 85) return "Gold";
  if (trustScore >= 70) return "Silver";
  return "New";
}

async function getWhySentence(
  provider: ProviderRow,
  distanceKm: number,
  etaMinutes: number
) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const fallback = `${provider.name} is a strong match with a ${provider.rating.toFixed(1)} rating, ${provider.trust_score}% trust score, and approximately ${Math.round(distanceKm)} km away.`;

  if (!apiKey) return fallback;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-3-5-haiku-latest",
        max_tokens: 80,
        messages: [{
          role: "user",
          content: `Write exactly one sentence explaining why this provider is a good match. Return only the sentence. Provider: ${provider.name}. Rating: ${provider.rating}. Trust score: ${provider.trust_score}. Available now: ${provider.available}. Distance: ${distanceKm.toFixed(1)} km. Typical response: ${etaMinutes} minutes.`,
        }],
      }),
    });

    if (!response.ok) return fallback;
    const data = await response.json();
    const sentence = data?.content?.find(
      (item: { type?: string; text?: string }) => item.type === "text"
    )?.text?.trim();
    return sentence || fallback;
  } catch {
    return fallback;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = matchSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();
    await ensureDemoSeed(supabase);
    let customerLat = body.lat;
    let customerLng = body.lng;

    if (body.cityName) {
      const resolvedCityId = await resolveCity(supabase, body.cityName);
      if (resolvedCityId) {
        const { data: existingCity } = await supabase
          .from("cities")
          .select("lat, lng")
          .eq("id", resolvedCityId)
          .limit(1)
          .maybeSingle();
        if (existingCity) {
          customerLat = customerLat ?? existingCity.lat ?? undefined;
          customerLng = customerLng ?? existingCity.lng ?? undefined;
        }
      }
    }

    const requestedSkills = Array.from(
      new Set(body.issues.map((issue) => issue.skill))
    );

    const { data, error } = await supabase
      .from("providers")
      .select(
        "id, name, user_id, city_id, skills, lat, lng, rating, avg_response_mins, repeat_customer_pct, trust_score, available, subscription_status"
      )
      .eq("subscription_status", "active");

    if (error) {
      return NextResponse.json(
        { error: "Could not load providers", details: error.message },
        { status: 500 }
      );
    }

    const allProviders = (data || []) as ProviderRow[];
    const providerIds = allProviders.map((provider) => provider.id);
    const { data: subscriptions } =
      providerIds.length > 0
        ? await supabase
            .from("subscriptions")
            .select("provider_id,status,trial_ends_at,current_period_end")
            .in("provider_id", providerIds)
        : { data: [] };

    const now = Date.now();
    const eligibleProviderIds = new Set(
      (subscriptions || [])
        .filter((subscription) => {
          if (subscription.status === "active") {
            if (!subscription.current_period_end) return true;
            return new Date(subscription.current_period_end).getTime() > now;
          }
          if (subscription.status === "trialing") {
            if (!subscription.trial_ends_at) return true;
            return new Date(subscription.trial_ends_at).getTime() > now;
          }
          return false;
        })
        .map((subscription) => subscription.provider_id)
    );

    let declinedIds: string[] = [];
    if (body.jobId) {
      const { data: jobRow } = await supabase
        .from("jobs")
        .select("declined_providers")
        .eq("id", body.jobId)
        .maybeSingle();
      if (Array.isArray(jobRow?.declined_providers)) {
        declinedIds = jobRow.declined_providers;
      }
    }

    const providers = allProviders.filter(
      (provider) =>
        !declinedIds.includes(provider.id) &&
        (eligibleProviderIds.has(provider.id) || provider.user_id == null)
    );
    const priceMin = body.issues.reduce((total, issue) => total + issue.price_min, 0);
    const priceMax = body.issues.reduce((total, issue) => total + issue.price_max, 0);

    const normalizeSkill = (value: string) =>
          value.toLowerCase().replace(/[\s_-]+/g, "");
    let scored = providers
          .filter((provider) => {
            const providerSkills = provider.skills.map(normalizeSkill);
            return requestedSkills.some((skill) =>
              providerSkills.includes(normalizeSkill(skill))
            );
          })
      .map((provider) => {
        const distanceKm =
          customerLat != null &&
          customerLng != null &&
          provider.lat != null &&
          provider.lng != null
            ? haversineKm(
                customerLat,
                customerLng,
                provider.lat,
                provider.lng
              )
            : simulatedDistance(provider.id);
        const etaMinutes = provider.avg_response_mins || 60;
        const distanceScore = 1 - Math.min(distanceKm / 50, 1);
        const trustScore = Math.min(provider.trust_score || 0, 100) / 100;
        const availabilityScore = provider.available ? 1 : 0;
        const responseScore = 1 - Math.min(etaMinutes / 120, 1);
        const score =
          distanceScore * 0.35 +
          trustScore * 0.30 +
          availabilityScore * 0.20 +
          responseScore * 0.15;

        return { provider, distanceKm, etaMinutes, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (scored.length === 0) {
      scored = providers
        .filter((provider) => provider.available)
        .slice(0, 3)
        .map((provider) => ({
          provider,
          distanceKm: simulatedDistance(provider.id),
          etaMinutes: provider.avg_response_mins || 60,
          score: 0,
        }));
    }

    if (scored.length < 3) {
      const existingIds = new Set(scored.map((item) => item.provider.id));
      for (const provider of providers) {
        if (scored.length >= 3) break;
        if (existingIds.has(provider.id)) continue;
        scored.push({
          provider,
          distanceKm: simulatedDistance(provider.id),
          etaMinutes: provider.avg_response_mins || 60,
          score: 0,
        });
      }
    }

    const matches = await Promise.all(
      scored.map(async ({ provider, distanceKm, etaMinutes, score }) => ({
        id: provider.id,
        name: provider.name,
        rating: Number(provider.rating),
        trustScore: provider.trust_score,
        trustBadge: trustBadge(provider.trust_score || 0),
        available: provider.available,
        distanceKm: Math.round(distanceKm * 10) / 10,
        etaMinutes,
        priceMin,
        priceMax,
        score: Math.round(score * 100),
        why: await getWhySentence(provider, distanceKm, etaMinutes),
      }))
    );

    let visitOptions: {
      bundle: null | {
        provider: (typeof matches)[number];
        skills: string[];
        visits: number;
        priceMin: number;
        priceMax: number;
      };
      separate: null | {
        providers: Array<(typeof matches)[number] & { skill: string }>;
        visits: number;
        priceMin: number;
        priceMax: number;
      };
    } = {
      bundle: null,
      separate: null,
    };

    if (requestedSkills.length > 1) {
      const bundleCandidate = providers
        .filter((provider) =>
          requestedSkills.every((skill) => provider.skills.includes(skill))
        )
        .map((provider) => {
          const distanceKm =
            customerLat != null &&
            customerLng != null &&
            provider.lat != null &&
            provider.lng != null
              ? haversineKm(
                  customerLat,
                  customerLng,
                  provider.lat,
                  provider.lng
                )
              : simulatedDistance(provider.id);
          const etaMinutes = provider.avg_response_mins || 60;
          const distanceScore = 1 - Math.min(distanceKm / 50, 1);
          const trustScore = Math.min(provider.trust_score || 0, 100) / 100;
          const availabilityScore = provider.available ? 1 : 0;
          const responseScore = 1 - Math.min(etaMinutes / 120, 1);
          const score =
            distanceScore * 0.35 +
            trustScore * 0.30 +
            availabilityScore * 0.20 +
            responseScore * 0.15;
          return { provider, distanceKm, etaMinutes, score };
        })
        .sort((a, b) => b.score - a.score)[0];

      if (bundleCandidate) {
        const { provider, distanceKm, etaMinutes, score } = bundleCandidate;
        visitOptions.bundle = {
          provider: {
            id: provider.id,
            name: provider.name,
            rating: Number(provider.rating),
            trustScore: provider.trust_score,
            trustBadge: trustBadge(provider.trust_score || 0),
            available: provider.available,
            distanceKm: Math.round(distanceKm * 10) / 10,
            etaMinutes,
            priceMin,
            priceMax,
            score: Math.round(score * 100),
            why: await getWhySentence(provider, distanceKm, etaMinutes),
          },
          skills: requestedSkills,
          visits: 1,
          priceMin,
          priceMax,
        };
      }

      const separateProviders = (
        await Promise.all(
          requestedSkills.map(async (skill) => {
            const candidate = providers
              .filter((provider) => provider.skills.includes(skill))
              .map((provider) => {
                const distanceKm =
                  customerLat != null &&
                  customerLng != null &&
                  provider.lat != null &&
                  provider.lng != null
                    ? haversineKm(
                        customerLat,
                        customerLng,
                        provider.lat,
                        provider.lng
                      )
                    : simulatedDistance(provider.id);
                const etaMinutes = provider.avg_response_mins || 60;
                const distanceScore = 1 - Math.min(distanceKm / 50, 1);
                const trustScore =
                  Math.min(provider.trust_score || 0, 100) / 100;
                const availabilityScore = provider.available ? 1 : 0;
                const responseScore =
                  1 - Math.min(etaMinutes / 120, 1);
                const score =
                  distanceScore * 0.35 +
                  trustScore * 0.30 +
                  availabilityScore * 0.20 +
                  responseScore * 0.15;
                return { provider, distanceKm, etaMinutes, score };
              })
              .sort((a, b) => b.score - a.score)[0];

            if (!candidate) return null;
            const { provider, distanceKm, etaMinutes, score } = candidate;
            return {
              id: provider.id,
              name: provider.name,
              rating: Number(provider.rating),
              trustScore: provider.trust_score,
              trustBadge: trustBadge(provider.trust_score || 0),
              available: provider.available,
              distanceKm: Math.round(distanceKm * 10) / 10,
              etaMinutes,
              priceMin: body.issues
                .filter((issue) => issue.skill === skill)
                .reduce((total, issue) => total + issue.price_min, 0),
              priceMax: body.issues
                .filter((issue) => issue.skill === skill)
                .reduce((total, issue) => total + issue.price_max, 0),
              score: Math.round(score * 100),
              why: await getWhySentence(provider, distanceKm, etaMinutes),
              skill,
            };
          })
        )
      ).filter(
        (
          provider
        ): provider is (typeof matches)[number] & {
          skill: string;
        } => provider !== null
      );

      if (separateProviders.length === requestedSkills.length) {
        visitOptions.separate = {
          providers: separateProviders,
          visits: separateProviders.length,
          priceMin,
          priceMax,
        };
      }
    }

    if (body.jobId) {
      await writeAgentEvent(
        supabase,
        body.jobId,
        "matching",
        `Matching agent: scored ${providers.length} eligible providers, picked ${matches.length}`,
        "done"
      );
    }

    return NextResponse.json({
      providers: matches,
      visitOptions,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid match request", details: error.flatten() },
        { status: 400 }
      );
    }

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: "Provider matching failed" },
      { status: 500 }
    );
  }
}
