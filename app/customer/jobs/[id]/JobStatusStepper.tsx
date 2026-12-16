"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { createBrowserRealtimeClient } from "@/lib/supabase/realtime";

const steps = [
  { key: "diagnosed", label: "Diagnosed" },
  { key: "matched", label: "Matched" },
  { key: "requested", label: "Requested" },
  { key: "accepted", label: "Accepted" },
  { key: "on_the_way", label: "On the way" },
  { key: "in_progress", label: "In progress" },
  { key: "completed", label: "Completed" },
  { key: "closed", label: "Closed" },
] as const;

const statusLabelMap: Record<string, string> = {
  pending: "Draft",
  draft: "Draft",
  diagnosed: "Diagnosed",
  matched: "Matched",
  requested: "Requested",
  accepted: "Accepted",
  on_the_way: "On the way",
  in_progress: "In progress",
  completed: "Completed",
  closed: "Closed",
  cancelled: "Cancelled",
  declined: "Declined",
};

export function JobStatusStepper({
  jobId,
  initialStatus,
  finalAmount,
  realtimeUrl,
  realtimeKey,
  onStatusUpdate,
}: {
  jobId: string;
  initialStatus: string;
  finalAmount: number | null;
  realtimeUrl?: string;
  realtimeKey?: string;
  onStatusUpdate?: (nextStatus: string, nextAmount: number | null) => void;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [amount, setAmount] = useState(finalAmount);
  const [liveNotice, setLiveNotice] = useState("");
  const prevStatusRef = useRef(initialStatus);

  useEffect(() => {
    setStatus(initialStatus);
    setAmount(finalAmount);
  }, [initialStatus, finalAmount]);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch(`/api/jobs/${jobId}/status`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        if (cancelled) return;
        if (data.status && data.status !== prevStatusRef.current) {
          prevStatusRef.current = data.status;
          setLiveNotice(
            `Status updated to ${statusLabelMap[data.status] || data.status}`
          );
        }
        setStatus(data.status);
        setAmount(data.final_amount ?? null);
        onStatusUpdate?.(data.status, data.final_amount ?? null);
      } catch {
        // Keep the last known status if a poll fails.
      }
    };

    poll();
    const interval = window.setInterval(poll, 3000);

    const client = createBrowserRealtimeClient(realtimeUrl, realtimeKey);
    const channel = client
      ? client
          .channel(`job-status-${jobId}`)
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "jobs",
              filter: `id=eq.${jobId}`,
            },
            () => {
              poll();
            }
          )
          .subscribe()
      : null;

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      if (client && channel) {
        client.removeChannel(channel);
      }
    };
  }, [jobId, realtimeUrl, realtimeKey, onStatusUpdate]);

  const activeIndex = steps.findIndex((step) => step.key === status);

  return (
    <div className="rounded-2xl border border-ink/[0.08] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Live job progress</h2>
        <div className="flex items-center gap-2">
          {liveNotice && (
            <span className="rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-green">
              {liveNotice}
            </span>
          )}
          <Badge tone={status === "cancelled" || status === "declined" ? "coral" : "green"}>
            {statusLabelMap[status] || status}
          </Badge>
        </div>
      </div>

      <ol className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-8">
        {steps.map((step, index) => {
          const complete = activeIndex >= 0 && index <= activeIndex;
          const isCurrent = activeIndex === index;
          return (
            <li key={step.key} className="text-center">
              <div
                className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                  complete
                    ? isCurrent
                      ? "bg-green text-white ring-4 ring-green/20"
                      : "bg-green text-white"
                    : "bg-ink/[0.07] text-ink/40"
                }`}
              >
                {complete ? "✓" : index + 1}
              </div>
              <p className="mt-2 text-[11px] font-bold leading-4 text-ink/65">
                {step.label}
              </p>
            </li>
          );
        })}
      </ol>

      {(status === "completed" || status === "closed") && amount != null && (
        <p className="mt-5 text-sm font-bold text-green">
          Final amount: ₹{amount.toLocaleString("en-IN")}
        </p>
      )}
    </div>
  );
}
