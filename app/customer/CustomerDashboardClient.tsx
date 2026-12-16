"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import {
  ProviderMapDynamic,
  type NearbyProvider,
} from "@/components/map/ProviderMapDynamic";
import type { ServiceCatalogItem } from "@/lib/serviceCatalog";

type CustomerTab = "overview" | "jobs" | "map" | "prices" | "upcoming";
type JobFilter = "all" | "active" | "completed" | "other";

export type CustomerJobItem = {
  id: string;
  short_id: string;
  description: string;
  status: string;
  price_min: number | null;
  price_max: number | null;
  final_amount: number | null;
  created_at: string;
  cityName: string | null;
};

export type CustomerReminderItem = {
  id: string;
  service: string;
  next_due: string;
  status?: string;
  provider_id: string | null;
  providerName: string | null;
};

export type CustomerNotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  created_at: string;
};

const sidebarItems: Array<{ key: CustomerTab; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "jobs", label: "My jobs" },
  { key: "map", label: "Nearby providers map" },
  { key: "prices", label: "Price guide" },
  { key: "upcoming", label: "Upcoming services" },
];

const activeStatuses = new Set([
  "pending",
  "draft",
  "diagnosed",
  "matched",
  "requested",
  "accepted",
  "on_the_way",
  "in_progress",
]);

export function CustomerDashboardClient({
  customerName,
  jobs,
  reminders,
  notifications = [],
  catalogItems,
  defaultLat,
  defaultLng,
}: {
  customerName: string;
  jobs: CustomerJobItem[];
  reminders: CustomerReminderItem[];
  notifications?: CustomerNotificationItem[];
  catalogItems: ServiceCatalogItem[];
  defaultLat: number;
  defaultLng: number;
}) {
  const [tab, setTab] = useState<CustomerTab>("overview");
  const [jobFilter, setJobFilter] = useState<JobFilter>("all");
  const [mapLat, setMapLat] = useState(defaultLat);
  const [mapLng, setMapLng] = useState(defaultLng);
  const [locationSearch, setLocationSearch] = useState("");
  const [mapSkill, setMapSkill] = useState("");
  const [mapGeoMsg, setMapGeoMsg] = useState("");
  const [nearbyProviders, setNearbyProviders] = useState<NearbyProvider[]>([]);
  const [mapMessage, setMapMessage] = useState<string | null>(null);
  const [priceSearch, setPriceSearch] = useState("");

  useEffect(() => {
    if (tab !== "map") return;
    let cancelled = false;
    const params = new URLSearchParams({
      lat: String(mapLat),
      lng: String(mapLng),
      radius: "25",
    });
    if (mapSkill) params.set("skill", mapSkill);
    fetch(`/api/providers/nearby?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setNearbyProviders(data.providers || []);
          setMapMessage(data.message || null);
        }
      })
      .catch(() => {
        if (!cancelled) setNearbyProviders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, mapLat, mapLng, mapSkill]);

  async function geocodeMapQuery() {
    const q = locationSearch.trim();
    if (q.length < 2) return;
    setMapGeoMsg("Locating...");
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not locate city.");
      setMapLat(data.lat);
      setMapLng(data.lng);
      setMapGeoMsg(`Showing providers near ${data.displayName}`);
    } catch (err) {
      setMapGeoMsg(err instanceof Error ? err.message : "Could not locate city.");
    }
  }

  const activeJobs = jobs.filter((j) => activeStatuses.has(j.status));
  const completedJobs = jobs.filter(
    (j) => j.status === "completed" || j.status === "closed"
  );
  const completedTotal = completedJobs.reduce(
    (sum, j) => sum + (j.final_amount || j.price_max || 0),
    0
  );
  const estimatedPlatformSavings = Math.round(completedTotal * 0.25);
  const nextReminder = reminders[0] || null;

  const filteredJobs = useMemo(() => {
    if (jobFilter === "active") return activeJobs;
    if (jobFilter === "completed") return completedJobs;
    if (jobFilter === "other") {
      return jobs.filter(
        (j) =>
          !activeStatuses.has(j.status) &&
          j.status !== "completed" &&
          j.status !== "closed"
      );
    }
    return jobs;
  }, [jobFilter, jobs, activeJobs, completedJobs]);

  const filteredPrices = useMemo(() => {
    const q = priceSearch.trim().toLowerCase();
    if (!q) return catalogItems.slice(0, 12);
    return catalogItems.filter(
      (item) =>
        item.problem_name.toLowerCase().includes(q) ||
        item.category_name.toLowerCase().includes(q)
    );
  }, [catalogItems, priceSearch]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-6">
        <div>
          <Badge>Customer hub</Badge>
          <h1 className="mt-2 text-2xl font-black sm:text-3xl">
            Welcome back, {customerName}
          </h1>
        </div>
        <LinkButton href="/customer/new">New request</LinkButton>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-1.5">
          <Link
            href="/customer/new"
            className="block w-full rounded-xl bg-lime px-4 py-3 text-sm font-black text-ink transition hover:opacity-90"
          >
            + New request
          </Link>
          {sidebarItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm font-bold transition ${
                  active
                    ? "bg-green text-white"
                    : "bg-white text-ink/75 hover:bg-mint/60 hover:text-ink"
                }`}
              >
                <span>{item.label}</span>
                {item.key === "jobs" && jobs.length > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-black ${
                      active ? "bg-white text-green" : "bg-cream text-ink/70"
                    }`}
                  >
                    {jobs.length}
                  </span>
                )}
              </button>
            );
          })}
          <Link
            href="/prices"
            className="block w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-left text-sm font-bold text-ink/80 hover:border-green hover:text-green"
          >
            Full price guide →
          </Link>
        </aside>

        <div className="space-y-6">
          {tab === "overview" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">Active jobs</p>
                  <p className="mt-2 text-3xl font-black">{activeJobs.length}</p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">Completed jobs</p>
                  <p className="mt-2 text-3xl font-black">
                    {completedJobs.length}
                  </p>
                </Card>
                <Card className="bg-mint p-5">
                  <p className="text-xs font-bold text-green">
                    Money saved vs 25% platform
                  </p>
                  <p className="mt-2 text-3xl font-black text-ink">
                    ₹{estimatedPlatformSavings.toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-[11px] text-ink/60">
                    Informational: 0% job commission markup
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">
                    Next service due
                  </p>
                  <p className="mt-2 text-lg font-black">
                    {nextReminder ? nextReminder.service : "None scheduled"}
                  </p>
                  {nextReminder && (
                    <p className="mt-1 text-xs text-ink/60">
                      Due{" "}
                      {new Date(nextReminder.next_due).toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short", year: "numeric" }
                      )}
                    </p>
                  )}
                </Card>
              </div>

              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-black">Recent jobs</h2>
                  <button
                    type="button"
                    onClick={() => setTab("jobs")}
                    className="text-xs font-bold text-green hover:underline"
                  >
                    View all →
                  </button>
                </div>
                {jobs.length === 0 ? (
                  <div className="mt-4 rounded-xl bg-cream p-5 text-sm text-ink/65">
                    You have not created a service request yet.{" "}
                    <Link
                      href="/customer/new"
                      className="font-bold text-green hover:underline"
                    >
                      Start your first request →
                    </Link>
                  </div>
                ) : (
                  <div className="mt-3 divide-y divide-ink/10">
                    {jobs.slice(0, 4).map((job) => (
                      <Link
                        key={job.id}
                        href={`/customer/jobs/${job.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 hover:opacity-80"
                      >
                        <div>
                          <p className="text-sm font-bold text-ink">
                            {job.short_id} · {job.description}
                          </p>
                          <p className="text-xs text-ink/55">
                            {job.cityName || "India"}
                          </p>
                        </div>
                        <Badge tone="gray">
                          {job.status.replace(/_/g, " ")}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {tab === "jobs" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-black">My jobs</h2>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["all", "All"],
                      ["active", "Active"],
                      ["completed", "Completed"],
                      ["other", "Cancelled / Declined"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setJobFilter(key)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        jobFilter === key
                          ? "bg-green text-white"
                          : "border border-ink/10 bg-white text-ink/70"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredJobs.length === 0 ? (
                <Card className="p-6 text-sm text-ink/60">
                  No jobs match this filter yet.
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filteredJobs.map((job) => (
                    <Card key={job.id} className="p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-ink/50">
                          {job.short_id}
                        </span>
                        <Badge tone="green">
                          {job.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <h3 className="mt-2 font-bold text-ink">
                        {job.description}
                      </h3>
                      <p className="mt-1 text-xs text-ink/60">
                        {job.cityName || "India"} ·{" "}
                        {new Date(job.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                      <div className="mt-4 flex items-center justify-between">
                        <span className="text-sm font-black">
                          {job.final_amount != null
                            ? `₹${job.final_amount.toLocaleString("en-IN")}`
                            : job.price_min != null && job.price_max != null
                              ? `₹${job.price_min.toLocaleString("en-IN")}–₹${job.price_max.toLocaleString("en-IN")}`
                              : "Pending estimate"}
                        </span>
                        <LinkButton
                          href={`/customer/jobs/${job.id}`}
                          variant="secondary"
                          className="px-4 py-2 text-xs"
                        >
                          Open job
                        </LinkButton>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "map" && (
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-black">Nearby providers</h2>
                  <p className="text-xs text-ink/60">
                    Pick your city or GPS location to inspect nearby providers and
                    view their full profile.
                  </p>
                </div>
                <LinkButton href="/customer/new" variant="secondary" className="text-xs">
                  Book with location
                </LinkButton>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto]">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={locationSearch}
                    onChange={(e) => setLocationSearch(e.target.value)}
                    placeholder="Type city or area (e.g. Amalapuram, Mumbai)..."
                    className="w-full rounded-xl border border-ink/10 bg-cream px-3 py-2 text-sm outline-none focus:border-green"
                  />
                  <button
                    type="button"
                    onClick={geocodeMapQuery}
                    className="rounded-xl border border-ink/10 bg-white px-4 py-2 text-xs font-bold hover:border-green"
                  >
                    Find
                  </button>
                </div>
                <select
                  value={mapSkill}
                  onChange={(e) => setMapSkill(e.target.value)}
                  className="rounded-xl border border-ink/10 bg-cream px-3 py-2 text-sm outline-none focus:border-green"
                >
                  <option value="">All skills</option>
                  <option value="plumbing">Plumbing</option>
                  <option value="electrical">Electrical</option>
                  <option value="ac-repair">AC Repair</option>
                  <option value="cleaning">Cleaning</option>
                  <option value="carpentry">Carpentry</option>
                  <option value="pest-control">Pest Control</option>
                  <option value="painting">Painting</option>
                  <option value="appliance-repair">Appliance Repair</option>
                  <option value="cooking">Cooking</option>
                  <option value="gardening">Gardening</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!navigator.geolocation) return;
                    navigator.geolocation.getCurrentPosition((pos) => {
                      setMapLat(pos.coords.latitude);
                      setMapLng(pos.coords.longitude);
                      setMapGeoMsg("Using your current GPS location");
                    });
                  }}
                  className="rounded-xl bg-mint px-4 py-2 text-xs font-bold text-green"
                >
                  Use my current location
                </button>
              </div>
              {mapGeoMsg && (
                <p className="text-xs font-semibold text-ink/70">{mapGeoMsg}</p>
              )}
              {mapMessage && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                  {mapMessage}
                </p>
              )}
              <ProviderMapDynamic
                customerLat={mapLat}
                customerLng={mapLng}
                providers={nearbyProviders}
                onSelectProvider={(provider) => {
                  window.location.href = `/customer/new?providerId=${provider.id}`;
                }}
              />
            </Card>
          )}

          {tab === "prices" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-black">Price guide</h2>
                <Link
                  href="/prices"
                  className="text-xs font-bold text-green hover:underline"
                >
                  Open full price guide →
                </Link>
              </div>
              <input
                type="search"
                value={priceSearch}
                onChange={(e) => setPriceSearch(e.target.value)}
                placeholder="Search common problems..."
                className="w-full rounded-xl border border-ink/10 bg-white px-4 py-3 text-sm outline-none focus:border-green"
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPrices.map((item) => (
                  <Card key={item.id} className="p-4">
                    <Badge tone="gray">{item.category_name}</Badge>
                    <p className="mt-2 font-bold">{item.problem_name}</p>
                    <p className="mt-1 text-lg font-black text-green">
                      ₹{item.typical_min.toLocaleString("en-IN")}–₹
                      {item.typical_max.toLocaleString("en-IN")}
                    </p>
                    <Link
                      href={`/customer/new?problem=${encodeURIComponent(item.problem_name)}`}
                      className="mt-3 inline-block text-xs font-bold text-ink/70 hover:text-green"
                    >
                      Request this →
                    </Link>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {tab === "upcoming" && (
            <div className="space-y-4">
              <h2 className="text-xl font-black">Upcoming services</h2>
              {notifications.length > 0 && (
                <Card className="border-green/20 bg-mint p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-green">
                    Service notifications
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {notifications.map((n) => (
                      <li key={n.id}>
                        <strong>{n.title}:</strong> {n.message}
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
              {reminders.length === 0 ? (
                <Card className="p-6 text-sm text-ink/60">
                  No maintenance reminders scheduled yet. Completing AC, pest
                  control, water purifier, or deep cleaning services schedules
                  your next check automatically.
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {reminders.map((rem) => {
                    const diffDays = Math.ceil(
                      (new Date(rem.next_due).getTime() - Date.now()) / 86400000
                    );
                    const dueLabel =
                      diffDays < 0
                        ? `Overdue by ${Math.abs(diffDays)} day(s)`
                        : diffDays <= 7
                          ? `Due in ${diffDays} day(s)`
                          : `Due ${new Date(rem.next_due).toLocaleDateString(
                              "en-IN",
                              { day: "numeric", month: "short", year: "numeric" }
                            )}`;
                    return (
                      <Card key={rem.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={diffDays < 0 ? "coral" : "green"}>
                            {diffDays < 0
                              ? "Overdue"
                              : diffDays <= 7
                                ? "Due this week"
                                : "Scheduled"}
                          </Badge>
                          <span className="text-xs font-bold capitalize text-ink/50">
                            {rem.status || "scheduled"}
                          </span>
                        </div>
                        <h3 className="mt-3 text-lg font-bold">{rem.service}</h3>
                        <p className="mt-1 text-sm text-ink/60">
                          {dueLabel}
                          {rem.providerName ? ` · ${rem.providerName}` : ""}
                        </p>
                        <LinkButton
                          href={`/customer/new?service=${encodeURIComponent(
                            rem.service
                          )}${rem.provider_id ? `&providerId=${rem.provider_id}` : ""}`}
                          variant="secondary"
                          className="mt-4 w-full"
                        >
                          Book again
                        </LinkButton>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
