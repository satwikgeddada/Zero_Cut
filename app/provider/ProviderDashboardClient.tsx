"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import {
  AgentTimeline,
  type AgentEventItem,
} from "@/components/jobs/AgentTimeline";
import { createBrowserRealtimeClient } from "@/lib/supabase/realtime";
import { ProviderJobActions } from "./ProviderJobActions";
import { ProviderSelector } from "./ProviderDashboardControls";
import { EarningsSection } from "./EarningsSection";

type SidebarTab =
  | "overview"
  | "profile"
  | "skills"
  | "requests"
  | "active"
  | "earnings"
  | "trust"
  | "subscription"
  | "maintenance";

export type ProviderDashboardJob = {
  id: string;
  short_id: string;
  description: string;
  image_url?: string | null;
  status: string;
  price_min: number | null;
  price_max: number | null;
  final_amount: number | null;
  booked_slot?: string | null;
  booked_address?: string | null;
  booked_notes?: string | null;
  cityName?: string | null;
  distanceKm?: number | null;
  issues?: Array<{ id: string; problem: string; skill: string; urgency: string }>;
  events?: AgentEventItem[];
};

export type DashboardPayload = {
  provider: {
    id: string;
    name: string;
    phone?: string | null;
    city_id?: string | null;
    lat?: number | null;
    lng?: number | null;
    skills?: string[];
    bio?: string | null;
    experience_years?: number | null;
    photo_url?: string | null;
    service_radius_km?: number | null;
    price_per_visit?: number | null;
    available?: boolean;
    rating: number;
    avg_response_mins: number | null;
    repeat_customer_pct: number | null;
    trust_score: number | null;
    trustBadge: string;
    flagged?: boolean;
    flag_reason?: string | null;
    cities?: { name: string }[] | { name: string } | null;
  };
  incomingJobs: ProviderDashboardJob[];
  activeJobs: ProviderDashboardJob[];
  completedJobs: ProviderDashboardJob[];
  subscription: {
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
    amount: number;
    plan: string;
    daysLeft: number;
  } | null;
  earnings: {
    totalEarned: number;
    thisMonthEarned: number;
    commissionTaken: number;
    flatFee: number;
    moneyKept: number;
    monthly: Array<{ label: string; zerocut: number; commission: number }>;
  };
  trustBreakdown: {
    rating: number;
    avgResponseMins: number;
    repeatCustomerPct: number;
    followupSuccessPct: number;
    ratingScore: number;
    responseScore: number;
    repeatScore: number;
    followupScore: number;
    ratingContribution: number;
    responseContribution: number;
    repeatContribution: number;
    followupContribution: number;
  };
  recentRatings: Array<{
    id: string;
    customer_name: string;
    rating: number;
    comment?: string | null;
    created_at: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    read: boolean;
    created_at: string;
  }>;
  allCategories: Array<{ id: string; name: string; slug: string }>;
  providerSkills: Array<{
    id: string;
    category_id: string;
    price_per_visit: number | null;
    categories?: { id: string; name: string; slug: string }[] | { id: string; name: string; slug: string } | null;
  }>;
  requestHistory: Array<{
    id: string;
    job_id: string;
    status: string;
    decline_reason?: string | null;
    offered_at: string;
    responded_at?: string | null;
    jobs?: { short_id?: string | null; description?: string; status?: string }[] | { short_id?: string | null; description?: string; status?: string } | null;
  }>;
  failedFollowups: Array<{ id: string; job_id: string; comment?: string | null }>;
  alert: string | null;
  reminders: Array<{
    id: string;
    customer_id: string;
    service: string;
    next_due: string;
    status?: string;
  }>;
};

type NotificationItem = {
  id: string;
  text: string;
  createdAt: string;
  read: boolean;
};

const sidebarItems: Array<{ key: SidebarTab; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "profile", label: "Profile" },
  { key: "skills", label: "Skills" },
  { key: "requests", label: "Requests" },
  { key: "active", label: "Active jobs" },
  { key: "earnings", label: "Earnings" },
  { key: "trust", label: "Ratings & Trust" },
  { key: "subscription", label: "Subscription" },
  { key: "maintenance", label: "Maintenance" },
];

function extractCityName(
  cities: { name: string }[] | { name: string } | null | undefined
) {
  if (!cities) return "";
  return Array.isArray(cities) ? cities[0]?.name || "" : cities.name || "";
}

export function ProviderDashboardClient({
  providerId,
  providerOptions,
  showSelector,
  initialData,
  realtimeUrl,
  realtimeKey,
}: {
  providerId: string;
  providerOptions: Array<{ id: string; name: string }>;
  showSelector: boolean;
  initialData: DashboardPayload;
  realtimeUrl?: string;
  realtimeKey?: string;
}) {
  const [data, setData] = useState<DashboardPayload>(initialData);
  const [activeTab, setActiveTab] = useState<SidebarTab>(
    initialData.incomingJobs.length > 0 ? "requests" : "overview"
  );
  const [bellOpen, setBellOpen] = useState(false);
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});
  const [reminderNotice, setReminderNotice] = useState("");

  // Profile form state
  const [profileName, setProfileName] = useState(initialData.provider.name);
  const [profilePhone, setProfilePhone] = useState(initialData.provider.phone || "");
  const [profileCity, setProfileCity] = useState(extractCityName(initialData.provider.cities));
  const [profileBio, setProfileBio] = useState(initialData.provider.bio || "");
  const [profileExp, setProfileExp] = useState(String(initialData.provider.experience_years ?? 1));
  const [profileLat, setProfileLat] = useState(initialData.provider.lat != null ? String(initialData.provider.lat) : "");
  const [profileLng, setProfileLng] = useState(initialData.provider.lng != null ? String(initialData.provider.lng) : "");
  const [profileRadius, setProfileRadius] = useState(String(initialData.provider.service_radius_km ?? 15));
  const [profilePrice, setProfilePrice] = useState(initialData.provider.price_per_visit != null ? String(initialData.provider.price_per_visit) : "");
  const [profileAvailable, setProfileAvailable] = useState(initialData.provider.available ?? true);
  const [profilePhoto, setProfilePhoto] = useState(initialData.provider.photo_url || "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  // Skills form state
  const [selectedSkills, setSelectedSkills] = useState<Record<string, { enabled: boolean; price: string }>>(() => {
    const map: Record<string, { enabled: boolean; price: string }> = {};
    for (const ps of initialData.providerSkills) {
      map[ps.category_id] = {
        enabled: true,
        price: ps.price_per_visit != null ? String(ps.price_per_visit) : "",
      };
    }
    for (const cat of initialData.allCategories) {
      if (!map[cat.id] && (initialData.provider.skills || []).includes(cat.slug)) {
        map[cat.id] = { enabled: true, price: "" };
      }
    }
    return map;
  });
  const [skillsSaving, setSkillsSaving] = useState(false);
  const [skillsMessage, setSkillsMessage] = useState("");
  const [skillsError, setSkillsError] = useState("");

  // Subscription mock activation state
  const [activatingPlan, setActivatingPlan] = useState(false);
  const [subMessage, setSubMessage] = useState("");
  const [subError, setSubError] = useState("");

  const [notifications, setNotifications] = useState<NotificationItem[]>(() => [
    ...initialData.notifications.map((n) => ({
      id: n.id,
      text: `${n.title}: ${n.message}`,
      createdAt: new Date(n.created_at).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      read: n.read,
    })),
    ...initialData.incomingJobs.map((job) => ({
      id: `req-${job.id}`,
      text: `New request ${job.short_id}: ${job.description}`,
      createdAt: new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      read: false,
    })),
  ]);

  const seenStatusesRef = useRef<Map<string, string>>(
    new Map(
      [
        ...initialData.incomingJobs,
        ...initialData.activeJobs,
        ...initialData.completedJobs,
      ].map((j) => [j.id, j.status])
    )
  );

  const refreshDashboard = useCallback(async () => {
    try {
      const res = await fetch(`/api/providers/${providerId}/dashboard`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const next: DashboardPayload = await res.json();

      const allNextJobs = [
        ...next.incomingJobs,
        ...next.activeJobs,
        ...next.completedJobs,
      ];
      const newNotifs: NotificationItem[] = [];
      for (const job of allNextJobs) {
        const prevStatus = seenStatusesRef.current.get(job.id);
        if (!prevStatus && job.status === "requested") {
          newNotifs.push({
            id: `req-${job.id}-${Date.now()}`,
            text: `New request ${job.short_id}: ${job.description}`,
            createdAt: new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            read: false,
          });
        } else if (prevStatus && prevStatus !== job.status) {
          newNotifs.push({
            id: `chg-${job.id}-${job.status}-${Date.now()}`,
            text: `Job ${job.short_id} moved to ${job.status.replace(/_/g, " ")}`,
            createdAt: new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            read: false,
          });
        }
        seenStatusesRef.current.set(job.id, job.status);
      }

      if (newNotifs.length > 0) {
        setNotifications((prev) => [...newNotifs, ...prev].slice(0, 20));
      }
      setData(next);
    } catch {
      // Keep current dashboard state if polling fails.
    }
  }, [providerId]);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  useEffect(() => {
    const interval = window.setInterval(refreshDashboard, 3000);
    const client = createBrowserRealtimeClient(realtimeUrl, realtimeKey);
    const channel = client
      ? client
          .channel(`provider-dash-${providerId}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "jobs" },
            () => {
              refreshDashboard();
            }
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "job_requests" },
            () => {
              refreshDashboard();
            }
          )
          .subscribe()
      : null;

    return () => {
      window.clearInterval(interval);
      if (client && channel) {
        client.removeChannel(channel);
      }
    };
  }, [providerId, refreshDashboard, realtimeUrl, realtimeKey]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileMessage("");
    setProfileError("");
    try {
      const res = await fetch(`/api/providers/${providerId}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profileName,
          phone: profilePhone || null,
          cityName: profileCity || undefined,
          bio: profileBio || null,
          experienceYears: Number(profileExp) || 0,
          lat: profileLat.trim() ? Number(profileLat) : null,
          lng: profileLng.trim() ? Number(profileLng) : null,
          serviceRadiusKm: Number(profileRadius) || 15,
          pricePerVisit: profilePrice.trim() ? Number(profilePrice) : null,
          available: profileAvailable,
          photoUrl: profilePhoto.trim() || null,
        }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.details || resData.error || "Could not save profile.");
      }
      setProfileMessage("Profile saved and reflected immediately for nearby customers.");
      await refreshDashboard();
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setProfileError("Browser geolocation is unavailable.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setProfileLat(pos.coords.latitude.toFixed(6));
        setProfileLng(pos.coords.longitude.toFixed(6));
        setProfileMessage("Updated coordinates from your device GPS.");
        setProfileError("");
      },
      (err) => {
        setProfileError(err.message || "Could not get GPS coordinates.");
      }
    );
  }

  async function handleGeocodeCity() {
    const q = profileCity.trim();
    if (!q) return;
    setProfileError("");
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const geo = await res.json();
      if (!res.ok) throw new Error(geo.error || "Could not geocode city.");
      setProfileLat(String(geo.lat));
      setProfileLng(String(geo.lng));
      setProfileMessage(`Pinned ${q} (${geo.lat.toFixed(4)}, ${geo.lng.toFixed(4)}).`);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not geocode city.");
    }
  }

  async function handleSaveSkills(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSkillsSaving(true);
    setSkillsMessage("");
    setSkillsError("");
    try {
      const chosen = Object.entries(selectedSkills)
        .filter(([, val]) => val.enabled)
        .map(([categoryId, val]) => ({
          categoryId,
          pricePerVisit: val.price.trim() ? Number(val.price) : null,
        }));
      if (chosen.length === 0) {
        throw new Error("Select at least one skill.");
      }
      const res = await fetch(`/api/providers/${providerId}/skills`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skills: chosen }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.details || resData.error || "Could not save skills.");
      }
      setSkillsMessage(`Saved ${chosen.length} skill(s) to provider_skills.`);
      await refreshDashboard();
    } catch (err) {
      setSkillsError(err instanceof Error ? err.message : "Could not save skills.");
    } finally {
      setSkillsSaving(false);
    }
  }

  async function handleActivatePlan() {
    setActivatingPlan(true);
    setSubMessage("");
    setSubError("");
    try {
      const res = await fetch("/api/provider/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      const resData = await res.json();
      if (!res.ok) {
        throw new Error(resData.details || resData.error || "Could not activate plan.");
      }
      setSubMessage("Plan activated (test mode): ₹2,000/month zero-commission active.");
      await refreshDashboard();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : "Could not activate plan.");
    } finally {
      setActivatingPlan(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 pb-6">
        <div className="flex items-center gap-3">
          {data.provider.photo_url ? (
            <Image
              src={data.provider.photo_url}
              alt={data.provider.name}
              width={48}
              height={48}
              unoptimized
              className="h-12 w-12 rounded-full border border-ink/10 object-cover"
            />
          ) : (
            <div className="grid h-12 w-12 place-items-center rounded-full bg-mint text-lg font-black text-green">
              {data.provider.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green">
                {data.provider.trustBadge} · Trust {data.provider.trust_score ?? 0}
              </Badge>
              <Badge tone={profileAvailable ? "green" : "gray"}>
                {profileAvailable ? "Online" : "Offline"}
              </Badge>
            </div>
            <h1 className="mt-1 text-2xl font-black sm:text-3xl">
              {data.provider.name}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {showSelector && (
            <div className="w-56">
              <ProviderSelector
                providers={providerOptions}
                selectedId={providerId}
              />
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              aria-label="Notifications"
              onClick={() => setBellOpen((open) => !open)}
              className="relative flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 bg-white text-lg shadow-sm hover:border-green"
            >
              <span>🔔</span>
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-coral px-1 text-[11px] font-black text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-ink/10 bg-white p-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-black">Notifications</p>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNotifications((prev) =>
                          prev.map((n) => ({ ...n, read: true }))
                        )
                      }
                      className="text-xs font-bold text-green hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="mt-3 text-xs text-ink/60">
                    No notifications yet.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        className={`rounded-xl p-2.5 text-xs ${
                          n.read ? "bg-cream/50 text-ink/60" : "bg-mint text-ink"
                        }`}
                      >
                        <p className="font-semibold">{n.text}</p>
                        <p className="mt-0.5 text-[10px] text-ink/50">
                          {n.createdAt}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-1.5">
          {sidebarItems.map((item) => {
            const count =
              item.key === "requests"
                ? data.incomingJobs.length
                : item.key === "active"
                  ? data.activeJobs.length
                  : null;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm font-bold transition ${
                  active
                    ? "bg-green text-white"
                    : "bg-white text-ink/75 hover:bg-mint/60 hover:text-ink"
                }`}
              >
                <span>{item.label}</span>
                {count != null && count > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-black ${
                      active ? "bg-white text-green" : "bg-coral text-white"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          <Link
            href="/prices?view=provider"
            className="block w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-left text-sm font-bold text-ink/80 hover:border-green hover:text-green"
          >
            Price guide →
          </Link>
        </aside>

        <div className="space-y-6">
          {data.alert && (
            <Card className="border-red-200 bg-red-50 p-4">
              <p className="text-sm font-bold text-red-700">{data.alert}</p>
            </Card>
          )}

          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">New requests</p>
                  <p className="mt-2 text-3xl font-black">
                    {data.incomingJobs.length}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">Active jobs</p>
                  <p className="mt-2 text-3xl font-black">
                    {data.activeJobs.length}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">
                    This month&apos;s earnings
                  </p>
                  <p className="mt-2 text-2xl font-black text-green">
                    ₹{data.earnings.thisMonthEarned.toLocaleString("en-IN")}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">
                    Trust score & badge
                  </p>
                  <p className="mt-2 text-2xl font-black">
                    {data.provider.trust_score ?? 0}%
                  </p>
                  <p className="mt-1 text-xs font-bold text-green">
                    {data.provider.trustBadge} badge
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-bold text-ink/50">Subscription</p>
                  <p className="mt-2 text-xl font-black capitalize">
                    {data.subscription?.status || "trialing"}
                  </p>
                  <p className="mt-1 text-xs text-ink/60">
                    {data.subscription?.status === "trialing"
                      ? `${data.subscription.daysLeft} trial days left`
                      : "₹2,000/mo · 0% cut"}
                  </p>
                </Card>
              </div>

              {data.incomingJobs.length > 0 && (
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-black">Latest incoming request</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("requests")}
                      className="text-xs font-bold text-green hover:underline"
                    >
                      View all →
                    </button>
                  </div>
                  <p className="mt-2 font-bold">
                    {data.incomingJobs[0].short_id} ·{" "}
                    {data.incomingJobs[0].description}
                  </p>
                  <ProviderJobActions
                    jobId={data.incomingJobs[0].id}
                    status={data.incomingJobs[0].status}
                    providerId={providerId}
                    canDecline
                    onUpdated={refreshDashboard}
                  />
                </Card>
              )}
            </div>
          )}

          {activeTab === "profile" && (
            <Card className="p-6">
              <h2 className="text-xl font-black">Profile & base location</h2>
              <p className="mt-1 text-xs text-ink/60">
                Changes save directly to your provider listing and update nearby
                customer results immediately.
              </p>

              <form className="mt-5 space-y-4" onSubmit={handleSaveProfile}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="p-name" className="mb-1 block text-xs font-bold">
                      Business / Provider name
                    </label>
                    <input
                      id="p-name"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-phone" className="mb-1 block text-xs font-bold">
                      Phone
                    </label>
                    <input
                      id="p-phone"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-city" className="mb-1 block text-xs font-bold">
                      City
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="p-city"
                        value={profileCity}
                        onChange={(e) => setProfileCity(e.target.value)}
                        placeholder="e.g. Amalapuram"
                        className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={handleGeocodeCity}
                        className="shrink-0 px-3 py-2 text-xs"
                      >
                        Pin city
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="p-exp" className="mb-1 block text-xs font-bold">
                      Years of experience
                    </label>
                    <input
                      id="p-exp"
                      type="number"
                      min="0"
                      max="60"
                      value={profileExp}
                      onChange={(e) => setProfileExp(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-radius" className="mb-1 block text-xs font-bold">
                      Service radius (km)
                    </label>
                    <input
                      id="p-radius"
                      type="number"
                      min="1"
                      max="100"
                      value={profileRadius}
                      onChange={(e) => setProfileRadius(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-price" className="mb-1 block text-xs font-bold">
                      Base price per visit (₹)
                    </label>
                    <input
                      id="p-price"
                      type="number"
                      min="0"
                      value={profilePrice}
                      onChange={(e) => setProfilePrice(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-lat" className="mb-1 block text-xs font-bold">
                      Latitude
                    </label>
                    <input
                      id="p-lat"
                      value={profileLat}
                      onChange={(e) => setProfileLat(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                  <div>
                    <label htmlFor="p-lng" className="mb-1 block text-xs font-bold">
                      Longitude
                    </label>
                    <input
                      id="p-lng"
                      value={profileLng}
                      onChange={(e) => setProfileLng(e.target.value)}
                      className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                    />
                  </div>
                </div>

                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleUseCurrentLocation}
                    className="text-xs"
                  >
                    Use my current location
                  </Button>
                </div>

                <div>
                  <label htmlFor="p-photo" className="mb-1 block text-xs font-bold">
                    Profile photo URL
                  </label>
                  <input
                    id="p-photo"
                    value={profilePhoto}
                    onChange={(e) => setProfilePhoto(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                  />
                </div>

                <div>
                  <label htmlFor="p-bio" className="mb-1 block text-xs font-bold">
                    Bio / experience summary
                  </label>
                  <textarea
                    id="p-bio"
                    rows={3}
                    value={profileBio}
                    onChange={(e) => setProfileBio(e.target.value)}
                    placeholder="Tell customers about your expertise..."
                    className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
                  />
                </div>

                <label className="flex items-center gap-3 rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={profileAvailable}
                    onChange={(e) => setProfileAvailable(e.target.checked)}
                    className="h-4 w-4 accent-green"
                  />
                  <span>Available for new bookings (Online)</span>
                </label>

                {profileMessage && (
                  <p className="text-sm font-bold text-green">{profileMessage}</p>
                )}
                {profileError && (
                  <p className="text-sm font-bold text-red-600">{profileError}</p>
                )}

                <Button type="submit" disabled={profileSaving}>
                  {profileSaving ? "Saving..." : "Save profile"}
                </Button>
              </form>
            </Card>
          )}

          {activeTab === "skills" && (
            <Card className="p-6">
              <h2 className="text-xl font-black">Skills & per-skill visit rates</h2>
              <p className="mt-1 text-xs text-ink/60">
                Select one or more service categories and set an optional custom
                visit fee per skill.
              </p>

              <form className="mt-5 space-y-3" onSubmit={handleSaveSkills}>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.allCategories.map((cat) => {
                    const entry = selectedSkills[cat.id] || {
                      enabled: false,
                      price: "",
                    };
                    return (
                      <div
                        key={cat.id}
                        className={`rounded-xl border p-3.5 transition ${
                          entry.enabled
                            ? "border-green bg-mint/40"
                            : "border-ink/10 bg-cream"
                        }`}
                      >
                        <label className="flex cursor-pointer items-center justify-between gap-2 text-sm font-bold">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={entry.enabled}
                              onChange={(e) =>
                                setSelectedSkills((prev) => ({
                                  ...prev,
                                  [cat.id]: {
                                    enabled: e.target.checked,
                                    price: prev[cat.id]?.price || "",
                                  },
                                }))
                              }
                              className="h-4 w-4 accent-green"
                            />
                            {cat.name}
                          </span>
                        </label>
                        {entry.enabled && (
                          <input
                            type="number"
                            min="0"
                            placeholder="Optional visit fee (₹)"
                            value={entry.price}
                            onChange={(e) =>
                              setSelectedSkills((prev) => ({
                                ...prev,
                                [cat.id]: {
                                  enabled: true,
                                  price: e.target.value,
                                },
                              }))
                            }
                            className="mt-2.5 w-full rounded-lg border border-ink/10 bg-white px-3 py-1.5 text-xs outline-none focus:border-green"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {skillsMessage && (
                  <p className="text-sm font-bold text-green">{skillsMessage}</p>
                )}
                {skillsError && (
                  <p className="text-sm font-bold text-red-600">{skillsError}</p>
                )}

                <Button type="submit" disabled={skillsSaving}>
                  {skillsSaving ? "Saving skills..." : "Save skills"}
                </Button>
              </form>
            </Card>
          )}

          {activeTab === "requests" && (
            <section className="space-y-6">
              <div className="space-y-4">
                <h2 className="text-xl font-black">Incoming requests</h2>
                {data.incomingJobs.length === 0 ? (
                  <Card className="p-6 text-sm text-ink/60">
                    No incoming requests right now. New requests appear live
                    automatically.
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {data.incomingJobs.map((job) => (
                      <Card key={job.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="coral">New request</Badge>
                          <span className="text-xs font-bold text-ink/50">
                            {job.short_id}
                          </span>
                        </div>

                        <h3 className="mt-3 text-lg font-bold">
                          {job.description}
                        </h3>

                        {job.issues && job.issues.length > 0 && (
                          <ul className="mt-2 space-y-1 text-xs text-ink/75">
                            {job.issues.map((issue) => (
                              <li key={issue.id}>
                                • {issue.problem} ({issue.skill}, {issue.urgency})
                              </li>
                            ))}
                          </ul>
                        )}

                        {job.image_url && (
                          <Image
                            src={job.image_url}
                            alt="Customer issue"
                            width={480}
                            height={144}
                            unoptimized
                            className="mt-3 h-36 w-full rounded-xl object-cover"
                          />
                        )}

                        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-cream p-3 text-xs text-ink/75">
                          <div>
                            <span className="font-bold text-ink">Distance:</span>{" "}
                            {job.distanceKm != null
                              ? `${job.distanceKm} km`
                              : "Nearby"}
                          </div>
                          <div>
                            <span className="font-bold text-ink">Area:</span>{" "}
                            {job.booked_address || job.cityName || "Customer area"}
                          </div>
                          <div>
                            <span className="font-bold text-ink">Price range:</span>{" "}
                            {job.price_min != null && job.price_max != null
                              ? `₹${job.price_min.toLocaleString("en-IN")}–₹${job.price_max.toLocaleString("en-IN")}`
                              : "TBD"}
                          </div>
                          <div>
                            <span className="font-bold text-ink">Slot:</span>{" "}
                            {job.booked_slot || "Flexible"}
                          </div>
                        </div>

                        <AgentTimeline
                          jobId={job.id}
                          initialEvents={job.events || []}
                          compact
                          realtimeUrl={realtimeUrl}
                          realtimeKey={realtimeKey}
                        />

                        <ProviderJobActions
                          jobId={job.id}
                          status={job.status}
                          providerId={providerId}
                          canDecline
                          onUpdated={refreshDashboard}
                        />
                      </Card>
                    ))}
                  </div>
                )}
              </div>

              <Card className="p-5">
                <h3 className="text-lg font-black">Request history</h3>
                {data.requestHistory.length === 0 ? (
                  <p className="mt-2 text-sm text-ink/60">
                    No request history yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-ink/10">
                    {data.requestHistory.map((req) => {
                      const jobRel = Array.isArray(req.jobs)
                        ? req.jobs[0]
                        : req.jobs;
                      return (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                        >
                          <div>
                            <p className="font-bold">
                              {jobRel?.short_id || req.job_id.slice(0, 8)} ·{" "}
                              {jobRel?.description || "Service request"}
                            </p>
                            {req.decline_reason && (
                              <p className="text-xs text-ink/60">
                                Reason: {req.decline_reason}
                              </p>
                            )}
                          </div>
                          <Badge
                            tone={
                              req.status === "accepted"
                                ? "green"
                                : req.status === "declined"
                                  ? "coral"
                                  : "gray"
                            }
                          >
                            {req.status}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </section>
          )}

          {activeTab === "active" && (
            <section className="space-y-4">
              <h2 className="text-xl font-black">Active jobs</h2>
              {data.activeJobs.length === 0 ? (
                <Card className="p-6 text-sm text-ink/60">
                  No active jobs right now.
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {data.activeJobs.map((job) => (
                    <Card key={job.id} className="p-5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge>{job.status.replace(/_/g, " ")}</Badge>
                        <span className="text-xs font-bold text-ink/50">
                          {job.short_id}
                        </span>
                      </div>
                      <h3 className="mt-3 text-lg font-bold">
                        {job.description}
                      </h3>
                      {(job.booked_address || job.cityName || job.booked_slot) && (
                        <p className="mt-1 text-xs text-ink/65">
                          {job.booked_address || job.cityName}
                          {job.booked_slot ? ` · ${job.booked_slot}` : ""}
                        </p>
                      )}
                      <ProviderJobActions
                        jobId={job.id}
                        status={job.status}
                        providerId={providerId}
                        onUpdated={refreshDashboard}
                      />
                    </Card>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === "earnings" && (
            <div className="space-y-6">
              <EarningsSection
                totalEarned={data.earnings.totalEarned}
                commissionTaken={data.earnings.commissionTaken}
                monthly={data.earnings.monthly}
              />
              {data.completedJobs.length > 0 && (
                <Card className="p-5">
                  <h3 className="text-base font-black">Completed jobs</h3>
                  <div className="mt-3 divide-y divide-ink/10">
                    {data.completedJobs.map((job) => (
                      <div
                        key={job.id}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div>
                          <span className="font-bold">{job.short_id}</span> ·{" "}
                          {job.description}
                        </div>
                        <span className="font-black text-green">
                          ₹
                          {(
                            job.final_amount ||
                            job.price_max ||
                            0
                          ).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          {activeTab === "subscription" && (
            <Card className="p-6">
              <h2 className="text-xl font-black">Subscription</h2>
              {data.subscription ? (
                <div className="mt-4 space-y-2 text-sm">
                  <p>
                    Status:{" "}
                    <Badge tone="green">{data.subscription.status}</Badge>
                  </p>
                  <p>Plan: ₹{data.subscription.amount}/month (0% commission)</p>
                  {data.subscription.status === "trialing" && (
                    <p>Free trial days left: {data.subscription.daysLeft}</p>
                  )}
                  {data.subscription.current_period_end && (
                    <p className="text-xs text-ink/60">
                      Period ends{" "}
                      {new Date(
                        data.subscription.current_period_end
                      ).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink/60">
                  ₹2,000/month zero-commission subscription (first 30 days free).
                </p>
              )}

              {subMessage && (
                <p className="mt-4 text-sm font-bold text-green">{subMessage}</p>
              )}
              {subError && (
                <p className="mt-4 text-sm font-bold text-red-600">{subError}</p>
              )}

              <div className="mt-5 flex flex-wrap gap-3">
                <Button
                  type="button"
                  disabled={activatingPlan || data.subscription?.status === "active"}
                  onClick={handleActivatePlan}
                >
                  {data.subscription?.status === "active"
                    ? "Plan active"
                    : activatingPlan
                      ? "Activating..."
                      : "Activate plan (test mode)"}
                </Button>
                <Link
                  href="/provider/subscription"
                  className="inline-flex items-center rounded-full border border-ink/10 bg-cream px-5 py-2.5 text-xs font-bold text-ink"
                >
                  Subscription page
                </Link>
              </div>
            </Card>
          )}

          {activeTab === "trust" && (
            <div className="space-y-5">
              {(data.provider.flagged || data.failedFollowups.length > 0) && (
                <Card className="border-red-200 bg-red-50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="coral">Provider flagged</Badge>
                    <span className="text-xs font-bold text-red-700">
                      Action required
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-red-800">
                    {data.provider.flag_reason ||
                      "A customer reported an unresolved issue at the 7-day follow-up."}
                  </p>
                </Card>
              )}

              <Card className="p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-black">Trust score breakdown</h2>
                    <p className="text-xs text-ink/60">
                      Formula: 40% rating + 20% response time + 20% repeat
                      customers + 20% follow-up success
                    </p>
                  </div>
                  <Badge tone="green">
                    {data.provider.trustBadge} · {data.provider.trust_score ?? 0}/100
                  </Badge>
                </div>

                <div className="mt-5 space-y-4">
                  {[
                    {
                      label: "Customer rating (40% weight)",
                      value: `★ ${data.trustBreakdown.rating.toFixed(1)} / 5.0`,
                      pct: data.trustBreakdown.ratingScore,
                      pts: `${data.trustBreakdown.ratingContribution} / 40 pts`,
                    },
                    {
                      label: "Response time (20% weight)",
                      value: `${data.trustBreakdown.avgResponseMins} mins avg`,
                      pct: data.trustBreakdown.responseScore,
                      pts: `${data.trustBreakdown.responseContribution} / 20 pts`,
                    },
                    {
                      label: "Repeat customers (20% weight)",
                      value: `${data.trustBreakdown.repeatCustomerPct}% repeat`,
                      pct: data.trustBreakdown.repeatScore,
                      pts: `${data.trustBreakdown.repeatContribution} / 20 pts`,
                    },
                    {
                      label: "Follow-up success (20% weight)",
                      value: `${data.trustBreakdown.followupSuccessPct}% fixed`,
                      pct: data.trustBreakdown.followupScore,
                      pts: `${data.trustBreakdown.followupContribution} / 20 pts`,
                    },
                  ].map((bar) => (
                    <div key={bar.label} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-ink">{bar.label}</span>
                        <span className="text-ink/70">
                          {bar.value} · <strong className="text-green">{bar.pts}</strong>
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-cream">
                        <div
                          className="h-full rounded-full bg-green transition-all"
                          style={{ width: `${Math.max(4, Math.min(100, bar.pct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="p-6">
                <h3 className="text-lg font-black">Recent customer reviews</h3>
                {data.recentRatings.length === 0 ? (
                  <p className="mt-2 text-sm text-ink/60">
                    No individual reviews recorded yet.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-ink/10">
                    {data.recentRatings.map((r) => (
                      <li key={r.id} className="py-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">{r.customer_name}</span>
                          <span className="font-black text-green">
                            {"★".repeat(r.rating)}{" "}
                            <span className="text-xs text-ink/50">({r.rating}/5)</span>
                          </span>
                        </div>
                        {r.comment && (
                          <p className="mt-1 text-xs text-ink/70">{r.comment}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="p-6">
                <h3 className="text-lg font-black">Follow-up alerts</h3>
                {data.failedFollowups.length === 0 ? (
                  <p className="mt-2 text-sm text-ink/60">
                    No unresolved follow-up alerts. All recent 7-day check-ins
                    are clean.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {data.failedFollowups.map((alert) => (
                      <li
                        key={alert.id}
                        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700"
                      >
                        Customer reported unresolved issue on job{" "}
                        {alert.job_id.slice(0, 8)}
                        {alert.comment ? ` — "${alert.comment}"` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}

          {activeTab === "maintenance" && (
            <section className="space-y-4">
              <h2 className="text-xl font-black">Upcoming repeat jobs</h2>
              {reminderNotice && (
                <p className="rounded-xl bg-mint px-4 py-3 text-sm font-bold text-green">
                  {reminderNotice}
                </p>
              )}
              {data.reminders.length === 0 ? (
                <Card className="p-6 text-sm text-ink/60">
                  No upcoming maintenance reminders yet. Completing AC, pest
                  control, water purifier, or deep cleaning jobs schedules
                  automatic repeat reminders.
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {data.reminders.map((reminder) => {
                    const sent =
                      remindedIds[reminder.id] || reminder.status === "reminded";
                    return (
                      <Card key={reminder.id} className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="green">Repeat job</Badge>
                          <span className="text-xs font-bold capitalize text-ink/50">
                            {sent ? "reminded" : reminder.status || "scheduled"}
                          </span>
                        </div>
                        <h3 className="mt-3 font-bold">{reminder.service}</h3>
                        <p className="mt-1 text-sm text-ink/60">
                          Due{" "}
                          {new Date(reminder.next_due).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={sent}
                          onClick={async () => {
                            const res = await fetch("/api/reminders/send", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                reminderId: reminder.id,
                                customerId: reminder.customer_id,
                                providerId,
                                service: reminder.service,
                              }),
                            });
                            if (res.ok) {
                              setRemindedIds((prev) => ({
                                ...prev,
                                [reminder.id]: true,
                              }));
                              setReminderNotice(
                                `In-app notification sent for ${reminder.service}.`
                              );
                            }
                          }}
                          className="mt-4 w-full"
                        >
                          {sent ? "Reminder sent" : "Send reminder now"}
                        </Button>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
