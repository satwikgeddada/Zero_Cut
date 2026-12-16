"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type Subscription = {
  status: "trialing" | "active" | "past_due" | "cancelled";
  trial_ends_at: string | null;
  current_period_end: string | null;
  amount: number;
  daysLeft: number;
  expiringSoon: boolean;
};

export default function SubscriptionPage() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadSubscription() {
    const response = await fetch("/api/provider/subscription");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setSubscription(data.subscription);
  }

  useEffect(() => {
    loadSubscription().catch((loadError) =>
      setError(loadError instanceof Error ? loadError.message : "Could not load subscription.")
    );
  }, []);

  async function activate() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/provider/subscription", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      await loadSubscription();
    } catch (activateError) {
      setError(activateError instanceof Error ? activateError.message : "Could not activate plan.");
    } finally {
      setLoading(false);
    }
  }

  const statusTone =
    subscription?.status === "active"
      ? "green"
      : subscription?.status === "trialing"
        ? "coral"
        : "gray";

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Badge tone="gray">Subscription</Badge>
      <h1 className="mt-4 text-3xl font-black">Your plan</h1>
      <Card className="mt-6 p-5 sm:p-7">
        {subscription?.expiringSoon && (
          <div className="mb-5 rounded-xl bg-coral/20 px-4 py-3 text-sm font-bold text-[#9A4D1F]">
            Expires in {subscription.daysLeft} days
          </div>
        )}
        {subscription ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-ink/50">Current status</p>
                <Badge tone={statusTone}>{subscription.status}</Badge>
              </div>
              {subscription.status === "trialing" && (
                <p className="text-sm font-bold">
                  {subscription.daysLeft} days left in trial
                </p>
              )}
            </div>
            <div className="rounded-xl bg-cream p-5">
              <p className="text-sm text-ink/50">Monthly plan</p>
              <p className="mt-1 text-3xl font-black">Rs 2000</p>
              <p className="mt-2 text-sm text-ink/60">
                Test mode, Razorpay later
              </p>
            </div>
            {subscription.status !== "active" && (
              <Button type="button" onClick={activate} disabled={loading} className="w-full">
                {loading ? "Activating..." : "Activate plan"}
              </Button>
            )}
          </div>
        ) : (
          <p className="text-sm text-ink/60">
            {error || "Loading subscription..."}
          </p>
        )}
        {error && <p className="mt-4 text-sm font-bold text-red-600">{error}</p>}
      </Card>
    </main>
  );
}
