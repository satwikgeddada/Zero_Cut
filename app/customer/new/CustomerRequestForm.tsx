"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  ProviderMapDynamic,
  type NearbyProvider,
} from "@/components/map/ProviderMapDynamic";
import type { ServiceCatalogItem } from "@/lib/serviceCatalog";

type City = {
  id: string;
  name: string;
  lat?: number | null;
  lng?: number | null;
};

const loadingSteps = [
  "Analysing photo...",
  "Identifying issues...",
  "Estimating price...",
] as const;

const featuredProblemNames = [
  "Leaking tap",
  "Tripped MCB",
  "Fan not working",
  "AC not cooling",
  "AC gas refill",
  "Clogged drain",
  "Switchboard repair",
  "Wall painting per room",
  "Pest control per room",
  "Cook per day",
];

export function CustomerRequestForm({
  cities,
  catalogItems = [],
  initialDescription = "",
  initialProblemName = "",
  preferredProviderId,
}: {
  cities: City[];
  catalogItems?: ServiceCatalogItem[];
  initialDescription?: string;
  initialProblemName?: string;
  preferredProviderId?: string;
}) {
  const router = useRouter();
  const [description, setDescription] = useState(initialDescription);
  const [cityName, setCityName] = useState("");
  const [addressQuery, setAddressQuery] = useState("");
  const [customerLat, setCustomerLat] = useState<number | null>(null);
  const [customerLng, setCustomerLng] = useState<number | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [geocoding, setGeocoding] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  const [selectedCatalogItem, setSelectedCatalogItem] =
    useState<ServiceCatalogItem | null>(
      () =>
        catalogItems.find(
          (item) =>
            item.problem_name.toLowerCase() ===
            initialProblemName.trim().toLowerCase()
        ) || null
    );

  const [nearbyProviders, setNearbyProviders] = useState<NearbyProvider[]>([]);
  const [nearbyMessage, setNearbyMessage] = useState<string | null>(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [selectedProviderId, setSelectedProviderId] = useState<
    string | undefined
  >(preferredProviderId);
  const [selectedProviderName, setSelectedProviderName] = useState("");

  const [imageBase64, setImageBase64] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState("");

  const geocodeCacheRef = useRef<
    Map<string, { lat: number; lng: number; displayName: string }>
  >(new Map());
  const lastGeocodeInputRef = useRef("");

  const chipItems = useMemo(() => {
    if (catalogItems.length === 0) return [];
    const byName = new Map(
      catalogItems.map((item) => [item.problem_name.toLowerCase(), item])
    );
    const featured = featuredProblemNames
      .map((name) => byName.get(name.toLowerCase()))
      .filter((item): item is ServiceCatalogItem => Boolean(item));
    if (featured.length >= 6) return featured;
    return catalogItems.slice(0, 10);
  }, [catalogItems]);

  useEffect(() => {
    const savedCity = window.localStorage.getItem("zerocut.lastCity");
    if (savedCity) {
      setCityName(savedCity);
      const match = cities.find(
        (c) => c.name.toLowerCase() === savedCity.toLowerCase()
      );
      if (match?.lat != null && match?.lng != null) {
        setCustomerLat(match.lat);
        setCustomerLng(match.lng);
        setLocationLabel(match.name);
      }
    } else if (cities[0]?.lat != null && cities[0]?.lng != null) {
      setCustomerLat(cities[0].lat);
      setCustomerLng(cities[0].lng);
      setLocationLabel(cities[0].name);
    }
  }, [cities]);

  useEffect(() => {
    if (!loading) return;
    const interval = window.setInterval(() => {
      setStepIndex((current) => (current + 1) % loadingSteps.length);
    }, 900);
    return () => window.clearInterval(interval);
  }, [loading]);

  async function runGeocode(query: string) {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const key = trimmed.toLowerCase();
    const cached = geocodeCacheRef.current.get(key);
    if (cached) {
      setCustomerLat(cached.lat);
      setCustomerLng(cached.lng);
      setLocationLabel(cached.displayName);
      setGeoError("");
      return;
    }

    setGeocoding(true);
    setGeoError("");
    try {
      const response = await fetch(
        `/api/geocode?q=${encodeURIComponent(trimmed)}`
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not locate that address.");
      }
      geocodeCacheRef.current.set(key, {
        lat: data.lat,
        lng: data.lng,
        displayName: data.displayName,
      });
      setCustomerLat(data.lat);
      setCustomerLng(data.lng);
      setLocationLabel(data.displayName || trimmed);
      if (!cityName.trim()) {
        setCityName(trimmed.split(",")[0].trim());
      }
    } catch (err) {
      setGeoError(
        err instanceof Error ? err.message : "Could not locate address."
      );
    } finally {
      setGeocoding(false);
    }
  }

  // Debounced Nominatim geocoding when typing address/city
  useEffect(() => {
    const query = addressQuery.trim();
    if (query.length < 3 || query === lastGeocodeInputRef.current) return;
    const timer = window.setTimeout(() => {
      lastGeocodeInputRef.current = query;
      runGeocode(query);
    }, 1100);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressQuery]);

  // Fetch nearby providers whenever customer coordinates or selected problem skill change
  useEffect(() => {
    if (customerLat == null || customerLng == null) return;
    let cancelled = false;
    setNearbyLoading(true);

    const params = new URLSearchParams({
      lat: String(customerLat),
      lng: String(customerLng),
      radius: "10",
    });
    if (selectedCatalogItem?.category_slug) {
      params.set("skill", selectedCatalogItem.category_slug);
    }

    fetch(`/api/providers/nearby?${params.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load nearby providers.");
        if (!cancelled) {
          setNearbyProviders(data.providers || []);
          setNearbyMessage(data.message || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNearbyProviders([]);
        }
      })
      .finally(() => {
        if (!cancelled) setNearbyLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [customerLat, customerLng, selectedCatalogItem]);

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setGeoError("Browser geolocation is not supported on this device.");
      return;
    }
    setLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCustomerLat(position.coords.latitude);
        setCustomerLng(position.coords.longitude);
        setLocationLabel("Your current GPS location");
        setLocating(false);
      },
      (err) => {
        setGeoError(err.message || "Could not get your current location.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleChipClick(item: ServiceCatalogItem) {
    setSelectedCatalogItem(item);
    setDescription(`${item.problem_name} at my home`);
  }

  async function handleImage(file: File | undefined) {
    if (!file) {
      setImageBase64(undefined);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => setImageBase64(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedCity = cityName.trim() || addressQuery.trim();
    if (!trimmedCity) {
      setError("Enter your city.");
      return;
    }
    window.localStorage.setItem("zerocut.lastCity", trimmedCity);

    setLoading(true);
    setStepIndex(0);

    try {
      const response = await fetch("/api/agent/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          cityName: trimmedCity,
          imageBase64,
          providerId: selectedProviderId,
          lat: customerLat ?? undefined,
          lng: customerLng ?? undefined,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        const message = data.details
          ? `${data.error}: ${data.details}`
          : data.error || "Could not diagnose the problem.";
        throw new Error(message);
      }

      router.push(
        `/customer/jobs/${data.jobId}${
          selectedProviderId
            ? `?providerId=${encodeURIComponent(selectedProviderId)}`
            : ""
        }`
      );
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not diagnose the problem."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      {chipItems.length > 0 && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-ink">
                Common problems and typical cost
              </h2>
              <p className="text-xs text-ink/60">
                Click any problem to prefill and see typical pricing before
                diagnosis.
              </p>
            </div>
            <Link
              href="/prices"
              className="text-xs font-bold text-green hover:underline"
            >
              Browse full price guide →
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {chipItems.map((item) => {
              const active = selectedCatalogItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleChipClick(item)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-green bg-green text-white"
                      : "border-ink/10 bg-cream text-ink hover:border-green/50"
                  }`}
                >
                  {item.problem_name} · ₹{item.typical_min}–₹{item.typical_max}
                </button>
              );
            })}
          </div>

          {selectedCatalogItem && (
            <div
              data-testid="selected-chip-range"
              className="mt-4 rounded-xl border border-green/20 bg-mint p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-green">
                    Typical range from price guide
                  </p>
                  <p className="mt-0.5 text-lg font-black text-ink">
                    {selectedCatalogItem.problem_name}: ₹
                    {selectedCatalogItem.typical_min.toLocaleString("en-IN")}–₹
                    {selectedCatalogItem.typical_max.toLocaleString("en-IN")}
                  </p>
                </div>
                <Badge tone="green">
                  ~{selectedCatalogItem.avg_duration_mins} mins
                </Badge>
              </div>
              <p className="mt-1 text-xs font-semibold text-ink/70">
                Final price is confirmed by the provider
              </p>
            </div>
          )}
        </Card>
      )}

      <Card className="p-5 sm:p-7">
        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="city" className="mb-2 block text-sm font-bold">
                City
              </label>
              <input
                id="city"
                type="text"
                list="city-suggestions"
                value={cityName}
                onChange={(event) => {
                  const val = event.target.value;
                  setCityName(val);
                  const matched = cities.find(
                    (c) => c.name.toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matched?.lat != null && matched?.lng != null) {
                    setCustomerLat(matched.lat);
                    setCustomerLng(matched.lng);
                    setLocationLabel(matched.name);
                  }
                }}
                disabled={loading}
                required
                placeholder="Type your city (e.g. Amalapuram)"
                className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
              />
              <datalist id="city-suggestions">
                {cities.map((city) => (
                  <option key={city.id} value={city.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="address-geocode" className="mb-2 block text-sm font-bold">
                Area or address on map
              </label>
              <div className="flex gap-2">
                <input
                  id="address-geocode"
                  type="text"
                  value={addressQuery}
                  onChange={(event) => setAddressQuery(event.target.value)}
                  disabled={loading}
                  placeholder="Type area/city to geocode..."
                  className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
                />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={geocoding || addressQuery.trim().length < 2}
                  onClick={() => runGeocode(addressQuery)}
                  className="shrink-0 px-4 py-2 text-xs"
                >
                  {geocoding ? "..." : "Find"}
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={locating}
              onClick={handleUseCurrentLocation}
              className="text-xs"
            >
              {locating ? "Detecting location..." : "Use my current location"}
            </Button>
            {customerLat != null && customerLng != null && (
              <span className="text-xs text-ink/65">
                Pinned: <strong>{locationLabel || "Selected location"}</strong> (
                {customerLat.toFixed(4)}, {customerLng.toFixed(4)})
              </span>
            )}
            {geoError && (
              <span className="text-xs font-bold text-red-600">{geoError}</span>
            )}
          </div>

          {customerLat != null && customerLng != null && (
            <div className="space-y-3 rounded-2xl border border-ink/10 bg-cream/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-ink">
                    Nearby verified providers
                  </h3>
                  <p className="text-xs text-ink/60">
                    {nearbyLoading
                      ? "Searching nearby providers..."
                      : `${nearbyProviders.length} provider(s) shown${
                          selectedCatalogItem
                            ? ` for ${selectedCatalogItem.category_name}`
                            : ""
                        }`}
                  </p>
                </div>
                {selectedProviderId && (
                  <div className="flex items-center gap-2">
                    <Badge tone="green">
                      Selected: {selectedProviderName || "Provider"}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProviderId(undefined);
                        setSelectedProviderName("");
                      }}
                      className="text-xs font-bold text-ink/60 hover:text-ink"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {nearbyMessage && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  {nearbyMessage}
                </p>
              )}

              <ProviderMapDynamic
                customerLat={customerLat}
                customerLng={customerLng}
                providers={nearbyProviders}
                selectedProviderId={selectedProviderId}
                onSelectProvider={(provider) => {
                  setSelectedProviderId(provider.id);
                  setSelectedProviderName(provider.name);
                }}
              />
            </div>
          )}

          <div>
            <label htmlFor="problem" className="mb-2 block text-sm font-bold">
              Describe the problem
            </label>
            <textarea
              id="problem"
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={loading}
              required
              minLength={3}
              placeholder="Example: My kitchen tap has been leaking for two days..."
              className="w-full resize-none rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
            />
          </div>

          <div>
            <label htmlFor="photo" className="mb-2 block text-sm font-bold">
              Add a photo{" "}
              <span className="font-normal text-ink/50">(optional)</span>
            </label>
            <input
              id="photo"
              type="file"
              accept="image/*"
              disabled={loading}
              onChange={(event) => handleImage(event.target.files?.[0])}
              className="block w-full rounded-xl border border-dashed border-ink/15 bg-cream px-4 py-6 text-sm file:mr-4 file:rounded-full file:border-0 file:bg-white file:px-4 file:py-2 file:text-sm file:font-bold"
            />
          </div>

          {loading && (
            <div className="flex items-center gap-3 rounded-xl bg-mint px-4 py-3 text-sm font-bold text-green">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-green border-t-transparent" />
              {loadingSteps[stepIndex]}
            </div>
          )}

          {error && <p className="text-sm font-bold text-red-600">{error}</p>}

          <Button type="submit" disabled={loading} className="w-full sm:w-auto">
            {loading ? "Diagnosing..." : "Diagnose problem"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
