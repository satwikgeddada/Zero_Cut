"use client";

import { FormEvent, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function ProviderJobActions({
  jobId,
  status,
  providerId,
  canDecline = false,
  onUpdated,
}: {
  jobId: string;
  status: string;
  providerId?: string;
  canDecline?: boolean;
  onUpdated?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [finalAmount, setFinalAmount] = useState("");
  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [error, setError] = useState("");

  async function moveStatus(
    nextStatus: "accepted" | "declined" | "on_the_way" | "in_progress" | "completed"
  ) {
    setLoading(true);
    setError("");

    try {
      const amount =
        nextStatus === "completed" ? Number(finalAmount) : undefined;
      if (
        nextStatus === "completed" &&
        (!Number.isFinite(amount) || (amount ?? -1) < 0 || finalAmount.trim() === "")
      ) {
        throw new Error("Enter the final amount.");
      }

      const response = await fetch(`/api/jobs/${jobId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === "declined" && providerId ? { providerId } : {}),
          ...(nextStatus === "declined" && declineReason.trim()
            ? { declineReason: declineReason.trim() }
            : {}),
          ...(amount != null ? { finalAmount: Math.round(amount) } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        const msg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(msg || "Could not update the job.");
      }
      setShowDeclineBox(false);
      setDeclineReason("");
      if (onUpdated) {
        onUpdated();
      } else {
        window.location.reload();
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

  if (status === "completed" || status === "closed") {
    return <Badge tone="green">Completed</Badge>;
  }

  return (
    <div className="mt-4">
      {status === "requested" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={loading}
              onClick={() => moveStatus("accepted")}
              className="flex-1"
            >
              {loading ? "Saving..." : "Accept"}
            </Button>
            {canDecline && !showDeclineBox && (
              <Button
                type="button"
                variant="secondary"
                disabled={loading}
                onClick={() => setShowDeclineBox(true)}
                className="flex-1"
              >
                Decline
              </Button>
            )}
          </div>

          {canDecline && showDeclineBox && (
            <div className="space-y-2 rounded-xl border border-ink/10 bg-cream p-3">
              <label
                htmlFor={`decline-reason-${jobId}`}
                className="block text-xs font-bold text-ink/70"
              >
                Optional decline reason
              </label>
              <input
                id={`decline-reason-${jobId}`}
                type="text"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                disabled={loading}
                placeholder="e.g. Busy at this slot or outside area"
                className="w-full rounded-xl border border-ink/10 bg-white px-3 py-2 text-xs outline-none focus:border-green"
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  disabled={loading}
                  onClick={() => moveStatus("declined")}
                  className="flex-1 py-2 text-xs"
                >
                  {loading ? "Passing on..." : "Confirm decline"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={loading}
                  onClick={() => {
                    setShowDeclineBox(false);
                    setDeclineReason("");
                  }}
                  className="py-2 text-xs"
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {status === "accepted" && (
        <Button
          type="button"
          disabled={loading}
          onClick={() => moveStatus("on_the_way")}
          className="w-full"
        >
          {loading ? "Updating..." : "On the way"}
        </Button>
      )}

      {status === "on_the_way" && (
        <Button
          type="button"
          disabled={loading}
          onClick={() => moveStatus("in_progress")}
          className="w-full"
        >
          {loading ? "Updating..." : "Start work"}
        </Button>
      )}

      {status === "in_progress" && (
        <form
          className="space-y-3"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            moveStatus("completed");
          }}
        >
          <label htmlFor={`final-${jobId}`} className="block text-sm font-bold">
            Final amount (₹)
          </label>
          <input
            id={`final-${jobId}`}
            type="number"
            min="0"
            required
            placeholder="Enter final amount"
            value={finalAmount}
            onChange={(event) => setFinalAmount(event.target.value)}
            className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
          />
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Completing..." : "Complete"}
          </Button>
        </form>
      )}

      {error && <p className="mt-3 text-sm font-bold text-red-600">{error}</p>}
    </div>
  );
}
