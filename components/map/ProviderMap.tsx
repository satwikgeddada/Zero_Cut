"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export type NearbyProvider = {
  id: string;
  name: string;
  bio?: string | null;
  experienceYears?: number;
  photoUrl?: string | null;
  skills: string[];
  skillPrices?: Array<{ slug: string; name: string; pricePerVisit: number | null }>;
  lat: number;
  lng: number;
  distanceKm: number;
  etaMinutes: number;
  rating: number;
  reviewCount?: number;
  recentReviews?: Array<{
    customer_name: string;
    rating: number;
    comment?: string | null;
    created_at: string;
  }>;
  trustScore: number;
  trustBadge: "Gold" | "Silver" | "New";
  pricePerVisit: number | null;
  serviceRadiusKm: number;
};

function createPinIcon(color: string, label: string, selected = false) {
  const ring = selected ? "0 0 0 4px rgba(23,33,27,0.35)" : "0 2px 6px rgba(0,0,0,0.3)";
  return L.divIcon({
    className: "zerocut-map-pin",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${color};color:#ffffff;font-size:11px;font-weight:800;border:2px solid #ffffff;box-shadow:${ring};">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function badgeColor(badge: NearbyProvider["trustBadge"]) {
  if (badge === "Gold") return "#d97706";
  if (badge === "Silver") return "#64748b";
  return "#16a34a";
}

function MapRecenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

export function ProviderMap({
  customerLat,
  customerLng,
  providers,
  selectedProviderId,
  onSelectProvider,
}: {
  customerLat: number;
  customerLng: number;
  providers: NearbyProvider[];
  selectedProviderId?: string;
  onSelectProvider: (provider: NearbyProvider) => void;
}) {
  const [viewedProfile, setViewedProfile] = useState<NearbyProvider | null>(null);

  const customerIcon = useMemo(
    () => createPinIcon("#2563eb", "You", false),
    []
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
          <div className="h-80 w-full sm:h-96">
            <MapContainer
              center={[customerLat, customerLng]}
              zoom={12}
              scrollWheelZoom={false}
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapRecenter lat={customerLat} lng={customerLng} />
              <Marker position={[customerLat, customerLng]} icon={customerIcon}>
                <Popup>
                  <p className="font-bold text-ink">Your location</p>
                  <p className="text-xs text-ink/65">
                    {customerLat.toFixed(4)}, {customerLng.toFixed(4)}
                  </p>
                </Popup>
              </Marker>

              {providers.map((provider) => {
                const selected = provider.id === selectedProviderId;
                const icon = createPinIcon(
                  badgeColor(provider.trustBadge),
                  provider.trustBadge[0],
                  selected
                );
                return (
                  <Marker
                    key={provider.id}
                    position={[provider.lat, provider.lng]}
                    icon={icon}
                  >
                    <Popup>
                      <div className="min-w-[190px] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-ink">
                            {provider.name}
                          </p>
                          <span className="rounded-full bg-mint px-2 py-0.5 text-[10px] font-bold text-green">
                            {provider.trustBadge}
                          </span>
                        </div>
                        <p className="text-xs text-ink/70">
                          Skills: {provider.skills.join(", ") || "General"}
                        </p>
                        <p className="text-xs font-semibold text-ink">
                          ★ {provider.rating.toFixed(1)} · {provider.distanceKm} km
                          away
                        </p>
                        <p className="text-xs text-ink/70">
                          ETA ~{provider.etaMinutes} mins ·{" "}
                          {provider.pricePerVisit
                            ? `₹${provider.pricePerVisit.toLocaleString("en-IN")} / visit`
                            : "Standard visit fee"}
                        </p>
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setViewedProfile(provider)}
                            className="flex-1 rounded-full border border-ink/15 bg-cream px-2.5 py-1.5 text-[11px] font-bold text-ink"
                          >
                            View profile
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectProvider(provider)}
                            className="flex-1 rounded-full bg-green px-2.5 py-1.5 text-[11px] font-bold text-white"
                          >
                            {selected ? "Selected" : "Select"}
                          </button>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t border-ink/10 bg-cream px-4 py-2 text-xs text-ink/70">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-[#2563eb]" />
              You
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-[#d97706]" />
              Gold trust
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-[#64748b]" />
              Silver trust
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full bg-[#16a34a]" />
              New trust
            </span>
          </div>
        </div>

        <div className="max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
          {providers.length === 0 ? (
            <div className="rounded-2xl border border-ink/10 bg-cream p-4 text-sm text-ink/60">
              No nearby providers matched your current location and filter.
            </div>
          ) : (
            providers.map((provider) => {
              const selected = provider.id === selectedProviderId;
              return (
                <div
                  key={provider.id}
                  className={`rounded-2xl border p-3.5 transition ${
                    selected
                      ? "border-green bg-mint/60"
                      : "border-ink/10 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {provider.photoUrl ? (
                        <Image
                          src={provider.photoUrl}
                          alt={provider.name}
                          width={36}
                          height={36}
                          unoptimized
                          className="h-9 w-9 shrink-0 rounded-full border border-ink/10 object-cover"
                        />
                      ) : (
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint text-xs font-black text-green">
                          {provider.name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {provider.name}
                        </p>
                        <p className="text-xs text-ink/60">
                          {provider.skills.join(", ") || "General"}
                          {provider.experienceYears
                            ? ` · ${provider.experienceYears} yrs exp`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <Badge
                      tone={
                        provider.trustBadge === "Gold"
                          ? "green"
                          : provider.trustBadge === "Silver"
                            ? "gray"
                            : "coral"
                      }
                    >
                      {provider.trustBadge}
                    </Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink/70">
                    <span className="font-bold text-ink">
                      ★ {provider.rating.toFixed(1)}
                    </span>
                    <span>{provider.distanceKm} km away</span>
                    <span>ETA ~{provider.etaMinutes} mins</span>
                    <span>
                      {provider.pricePerVisit
                        ? `₹${provider.pricePerVisit.toLocaleString("en-IN")} / visit`
                        : "Per-job quote"}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setViewedProfile(provider)}
                      className="flex-1 py-2 text-xs"
                    >
                      View profile
                    </Button>
                    <Button
                      type="button"
                      variant={selected ? "primary" : "secondary"}
                      onClick={() => onSelectProvider(provider)}
                      className="flex-1 py-2 text-xs"
                    >
                      {selected ? "Selected" : "Select"}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {viewedProfile && (
        <Card className="border-green/25 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {viewedProfile.photoUrl ? (
                <Image
                  src={viewedProfile.photoUrl}
                  alt={viewedProfile.name}
                  width={48}
                  height={48}
                  unoptimized
                  className="h-12 w-12 rounded-full border border-ink/10 object-cover"
                />
              ) : (
                <div className="grid h-12 w-12 place-items-center rounded-full bg-mint font-black text-green">
                  {viewedProfile.name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black text-ink">
                    {viewedProfile.name}
                  </h3>
                  <Badge tone="green">
                    {viewedProfile.trustBadge} · {viewedProfile.trustScore}%
                  </Badge>
                </div>
                <p className="text-xs text-ink/60">
                  ★ {viewedProfile.rating.toFixed(1)} ·{" "}
                  {viewedProfile.experienceYears ?? 1} yrs experience ·{" "}
                  {viewedProfile.distanceKm} km away (ETA ~
                  {viewedProfile.etaMinutes} mins)
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                onClick={() => onSelectProvider(viewedProfile)}
                className="px-4 py-2 text-xs"
              >
                Select provider
              </Button>
              <button
                type="button"
                onClick={() => setViewedProfile(null)}
                className="rounded-full border border-ink/10 px-3 py-1.5 text-xs font-bold text-ink/60 hover:text-ink"
              >
                Close
              </button>
            </div>
          </div>

          {viewedProfile.bio && (
            <p className="mt-3 text-sm leading-6 text-ink/80">
              {viewedProfile.bio}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {(viewedProfile.skillPrices && viewedProfile.skillPrices.length > 0
              ? viewedProfile.skillPrices
              : viewedProfile.skills.map((s) => ({
                  slug: s,
                  name: s,
                  pricePerVisit: viewedProfile.pricePerVisit,
                }))
            ).map((sk) => (
              <span
                key={sk.slug}
                className="rounded-full bg-cream px-3 py-1 text-xs font-bold text-ink"
              >
                {sk.name}
                {sk.pricePerVisit
                  ? ` · ₹${sk.pricePerVisit.toLocaleString("en-IN")}/visit`
                  : ""}
              </span>
            ))}
          </div>

          <div className="mt-4 border-t border-ink/10 pt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-ink/50">
              Recent reviews ({viewedProfile.reviewCount ?? 0})
            </p>
            {!viewedProfile.recentReviews ||
            viewedProfile.recentReviews.length === 0 ? (
              <p className="mt-1.5 text-xs text-ink/60">
                Verified provider on ZeroCut.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {viewedProfile.recentReviews.map((rev, idx) => (
                  <li
                    key={`${viewedProfile.id}-rev-${idx}`}
                    className="rounded-xl bg-cream px-3 py-2 text-xs"
                  >
                    <span className="font-bold">{rev.customer_name}</span> ·{" "}
                    <span className="font-bold text-green">
                      {"★".repeat(rev.rating)}
                    </span>
                    {rev.comment ? ` — ${rev.comment}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
