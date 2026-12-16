"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { createBrowserRealtimeClient } from "@/lib/supabase/realtime";

export type AgentEventItem = {
  id: string;
  job_id: string;
  agent: "diagnosis" | "pricing" | "matching" | "scheduling" | "followup";
  message: string;
  status: "running" | "done" | "error";
  created_at: string;
};

const agentLabels: Record<AgentEventItem["agent"], string> = {
  diagnosis: "Diagnosis",
  pricing: "Pricing",
  matching: "Matching",
  scheduling: "Scheduling",
  followup: "Follow-up",
};

const agentTones: Record<AgentEventItem["agent"], "green" | "gray" | "coral"> = {
  diagnosis: "green",
  pricing: "gray",
  matching: "green",
  scheduling: "coral",
  followup: "green",
};

export function AgentTimeline({
  jobId,
  initialEvents = [],
  compact = false,
  realtimeUrl,
  realtimeKey,
}: {
  jobId: string;
  initialEvents?: AgentEventItem[];
  compact?: boolean;
  realtimeUrl?: string;
  realtimeKey?: string;
}) {
  const [events, setEvents] = useState<AgentEventItem[]>(initialEvents);

  useEffect(() => {
    setEvents(initialEvents);
  }, [initialEvents]);

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      try {
        const res = await fetch(`/api/jobs/${jobId}/events`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.events)) {
          setEvents(data.events);
        }
      } catch {
        // Keep last loaded events if polling fails.
      }
    }

    loadEvents();
    const interval = window.setInterval(loadEvents, 3000);

    const client = createBrowserRealtimeClient(realtimeUrl, realtimeKey);
    const channel = client
      ? client
          .channel(`agent-events-${jobId}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "agent_events",
              filter: `job_id=eq.${jobId}`,
            },
            () => {
              loadEvents();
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
  }, [jobId, realtimeUrl, realtimeKey]);

  if (compact) {
    const recent = events.slice(-3);
    return (
      <div className="mt-3 rounded-xl border border-ink/10 bg-cream/70 p-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink/50">
          Agent activity
        </p>
        {recent.length === 0 ? (
          <p className="mt-1 text-xs text-ink/50">No agent activity logged yet.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {recent.map((ev) => (
              <li key={ev.id} className="text-xs text-ink/80">
                <span className="font-bold">{agentLabels[ev.agent]}:</span>{" "}
                {ev.message}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-black">Agent activity timeline</h2>
        <Badge tone="gray">{events.length} events</Badge>
      </div>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-ink/60">
          Agent activity will appear here as your job progresses.
        </p>
      ) : (
        <ol className="mt-4 space-y-3 border-l-2 border-green/25 pl-4">
          {events.map((ev) => (
            <li key={ev.id} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-green" />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={agentTones[ev.agent]}>
                  {agentLabels[ev.agent]}
                </Badge>
                <span className="text-xs text-ink/45">
                  {new Date(ev.created_at).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-1 text-sm text-ink/85">{ev.message}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
