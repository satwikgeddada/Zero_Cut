"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  ProviderMapDynamic,
  type NearbyProvider,
} from "@/components/map/ProviderMapDynamic";

type Issue = {
  skill: string;
  price_min: number;
  price_max: number;
};

type Match = {
  id: string;
  name: string;
  rating: number;
  trustScore: number;
  trustBadge?: "Gold" | "Silver" | "New";
  distanceKm: number;
  etaMinutes: number;
  priceMin: number;
  priceMax: number;
  why: string;
};

type VisitOptions = {
  bundle: null | {
    provider: Match;
    skills: string[];
    visits: number;
    priceMin: number;
    priceMax: number;
  };
  separate: null | {
    providers: Array<Match & { skill: string }>;
    visits: number;
    priceMin: number;
    priceMax: number;
  };
};

export function ProviderMatches({
  jobId,
  issues,
  cityName,
  lat,
  lng,
  selectedProviderId,
  onSelectProvider,
}: {
  jobId: string;
  issues: Issue[];
  cityName?: string;
  lat?: number;
  lng?: number;
  selectedProviderId?: string;
  onSelectProvider?: (provider: { id: string; name: string }) => void;
}) {
  const [providers, setProviders] = useState<Match[]>([]);
  const [nearbyProviders, setNearbyProviders] = useState<NearbyProvider[]>([]);
  const [mapCoords, setMapCoords] = useState<{ lat: number; lng: number } | null>(
    lat != null && lng != null ? { lat, lng } : null
  );
  const [nearbyMessage, setNearbyMessage] = useState<string | null>(null);
  const [visitOptions, setVisitOptions] = useState<VisitOptions>({
    bundle: null,
    separate: null,
  });
  const [loading, setLoading] = useState(true);
  const [bookingId, setBookingId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function findProviders(targetLat: number, targetLng: number) {
      if (!cancelled) {
        setMapCoords({ lat: targetLat, lng: targetLng });
      }
      try {
        const primarySkill = issues[0]?.skill || "";
        const nearbyUrl = `/api/providers/nearby?lat=${targetLat}&lng=${targetLng}&radius=10${
          primarySkill ? `&skill=${encodeURIComponent(primarySkill)}` : ""
        }`;
        const [response, nearbyRes] = await Promise.all([
          fetch("/api/agent/match", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              jobId,
              issues,
              lat: targetLat,
              lng: targetLng,
              cityName,
            }),
          }),
          fetch(nearbyUrl),
        ]);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not find providers.");
        const nearbyData = nearbyRes.ok ? await nearbyRes.json() : null;
        if (!cancelled) {
          setProviders(data.providers || []);
          setVisitOptions(
            data.visitOptions || { bundle: null, separate: null }
          );
          if (nearbyData) {
            setNearbyProviders(nearbyData.providers || []);
            setNearbyMessage(nearbyData.message || null);
          }
        }
      } catch (matchError) {
        if (!cancelled) {
          setError(
            matchError instanceof Error
              ? matchError.message
              : "Could not find providers."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (lat != null && lng != null) {
      findProviders(lat, lng);
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) =>
          findProviders(position.coords.latitude, position.coords.longitude),
        () => findProviders(12.9716, 77.5946)
      );
    } else {
      findProviders(12.9716, 77.5946);
    }

    return () => {
      cancelled = true;
    };
  }, [jobId, issues, cityName, lat, lng]);

  async function bookProvider(providerId: string, providerName?: string) {
    if (onSelectProvider) {
      onSelectProvider({ id: providerId, name: providerName || "Selected provider" });
      return;
    }
    setBookingId(providerId);
    setError("");
    try {
      const response = await fetch(`/api/jobs/${jobId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "requested", providerId }),
      });
      if (!response.ok) throw new Error("Could not book this provider.");
      window.location.reload();
    } catch (bookingError) {
      setError(
        bookingError instanceof Error
          ? bookingError.message
          : "Could not book this provider."
      );
    } finally {
      setBookingId("");
    }
  }

  if (loading) {
    return (
      <Card className="p-5 sm:p-6">
        <p className="font-bold text-green">Finding your top providers...</p>
      </Card>
    );
  }

  if (providers.length === 0) {
    return (
      <Card className="p-5 sm:p-6">
        <p className="text-ink/60">
          {error || "No matching providers are available yet."}
        </p>
      </Card>
    );
  }

  return (
    <section className="space-y-5">
      {mapCoords && nearbyProviders.length > 0 && (
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-black">Nearby providers on map</h2>
          {nearbyMessage && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              {nearbyMessage}
            </p>
          )}
          <ProviderMapDynamic
            customerLat={mapCoords.lat}
            customerLng={mapCoords.lng}
            providers={nearbyProviders}
            selectedProviderId={selectedProviderId || bookingId || undefined}
            onSelectProvider={(provider) => bookProvider(provider.id, provider.name)}
          />
        </Card>
      )}
      {(visitOptions.bundle || visitOptions.separate) && (
        <div className="grid gap-4 md:grid-cols-2">
          {visitOptions.bundle && (
            <Card className="border-green/20 bg-mint p-5">
              <Badge>Recommended</Badge>
              <h2 className="mt-3 text-xl font-black">
                Bundle into one visit
              </h2>
              <p className="mt-2 text-sm font-bold">
                {visitOptions.bundle.provider.name}
              </p>
              <p className="mt-1 text-sm text-ink/65">
                Handles {visitOptions.bundle.skills.join(", ")} in 1 visit.
              </p>
              <p className="mt-4 text-lg font-black">
                ₹{visitOptions.bundle.priceMin.toLocaleString("en-IN")}–₹
                {visitOptions.bundle.priceMax.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-ink/50">
                1 visit · estimated total
              </p>
              <Button
                type="button"
                disabled={bookingId === visitOptions.bundle.provider.id}
                onClick={() =>
                  bookProvider(
                    visitOptions.bundle!.provider.id,
                    visitOptions.bundle!.provider.name
                  )
                }
                className="mt-4 w-full"
              >
                {onSelectProvider
                  ? selectedProviderId === visitOptions.bundle.provider.id
                    ? "Selected"
                    : "Select bundle"
                  : bookingId === visitOptions.bundle.provider.id
                    ? "Booking..."
                    : "Book"}
              </Button>
            </Card>
          )}

          {visitOptions.separate && (
            <Card className="p-5">
              <Badge tone="gray">More specialists</Badge>
              <h2 className="mt-3 text-xl font-black">
                Separate specialists
              </h2>
              <div className="mt-3 space-y-2">
                {visitOptions.separate.providers.map((provider) => (
                  <p key={provider.id} className="text-sm text-ink/75">
                    <span className="font-bold">{provider.name}</span>
                    {" "}— {provider.skill}
                  </p>
                ))}
              </div>
              <p className="mt-4 text-lg font-black">
                ₹{visitOptions.separate.priceMin.toLocaleString("en-IN")}–₹
                {visitOptions.separate.priceMax.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-ink/50">
                {visitOptions.separate.visits}{" "}
                {visitOptions.separate.visits === 1 ? "visit" : "visits"} ·
                estimated total
              </p>
            </Card>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {providers.map((provider) => (
          <Card key={provider.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold">{provider.name}</h2>
              <Badge>
                {provider.trustBadge || (provider.trustScore >= 85 ? "Gold" : provider.trustScore >= 70 ? "Silver" : "New")} · {provider.trustScore}% trust
              </Badge>
            </div>
            <p className="mt-3 text-sm font-bold">
              ★ {provider.rating.toFixed(1)}
              <span className="ml-3 font-normal text-ink/60">
                {provider.distanceKm} km away
              </span>
            </p>
            <p className="mt-1 text-sm text-ink/60">
              ETA: ~{provider.etaMinutes} mins
            </p>
            <p className="mt-4 font-black">
              ₹{provider.priceMin.toLocaleString("en-IN")}–₹
              {provider.priceMax.toLocaleString("en-IN")}
            </p>
            <p className="mt-4 flex-1 text-sm leading-6 text-ink/65">
              {provider.why}
            </p>
            <Button
              type="button"
              variant={selectedProviderId === provider.id ? "primary" : "secondary"}
              disabled={bookingId === provider.id}
              onClick={() => bookProvider(provider.id, provider.name)}
              className="mt-5 w-full"
            >
              {onSelectProvider
                ? selectedProviderId === provider.id
                  ? "Selected"
                  : "Select provider"
                : bookingId === provider.id
                  ? "Booking..."
                  : "Book"}
            </Button>
          </Card>
        ))}
      </div>
      {error && <p className="text-sm font-bold text-red-600">{error}</p>}
    </section>
  );
}
