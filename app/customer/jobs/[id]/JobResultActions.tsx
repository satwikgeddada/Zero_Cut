"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function JobResultActions({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function updateStatus(status: "closed" | "matched") {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/jobs/${jobId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const data = await response.json();
      if (!response.ok) {
        const msg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(msg || "Could not update the job.");
      }

      if (status === "matched") {
        router.push(`/customer/jobs/${jobId}`);
      } else {
        router.refresh();
      }
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Could not update the job."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          disabled={loading}
          onClick={() => updateStatus("closed")}
          className="flex-1"
        >
          {loading ? "Updating..." : "I fixed it"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={loading}
          onClick={() => updateStatus("matched")}
          className="flex-1"
        >
          {loading ? "Finding pros..." : "I still need a pro"}
        </Button>
      </div>
      {error && <p className="mt-3 text-sm font-bold text-red-600">{error}</p>}
    </div>
  );
}
