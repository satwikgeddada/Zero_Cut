"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function DemoControls({ demoKey }: { demoKey?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function resetData(scenario: boolean) {
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/demo/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(demoKey ? { "x-demo-key": demoKey } : {}),
        },
        body: JSON.stringify({ scenario, key: demoKey }),
      });
      const data = await response.json();
      if (!response.ok) {
        const msg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(msg || "Could not reset demo.");
      }
      setMessage(
        scenario
          ? "Demo data loaded: Gold/Silver/New trust tiers, 4 reminders, 6 follow-up jobs, and preloaded scenario ready."
          : "Demo reset complete: demo accounts, catalog, trust tiers, reminders, and follow-ups restored."
      );
      if (scenario && data.scenarioJobId) {
        router.push(`/customer/jobs/${data.scenarioJobId}`);
      }
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Could not reset demo."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-xl font-black">Demo data & preloaded scenario</h2>
      <p className="mt-2 text-sm text-ink/65">
        Seeds 46 price guide problems, Gold/Silver/New providers with 10+
        ratings each, 4 customer maintenance reminders, 6 follow-up jobs (1
        flagged provider), demo accounts, and the leaking tap + faulty fan
        scenario.
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          disabled={loading}
          onClick={() => resetData(true)}
        >
          Load demo data
        </Button>
        <Button
          type="button"
          disabled={loading}
          onClick={() => resetData(false)}
          variant="secondary"
        >
          Reset
        </Button>
      </div>
      {message && <p className="mt-4 text-sm font-bold text-green">{message}</p>}
      {error && <p className="mt-4 text-sm font-bold text-red-600">{error}</p>}
    </Card>
  );
}
