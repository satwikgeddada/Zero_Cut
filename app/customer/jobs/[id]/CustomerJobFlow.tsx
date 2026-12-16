"use client";

import { FormEvent, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  AgentTimeline,
  type AgentEventItem,
} from "@/components/jobs/AgentTimeline";
import { JobStatusStepper } from "./JobStatusStepper";
import { ProviderMatches } from "./ProviderMatches";
import { FollowupDemo } from "./FollowupDemo";

export type FlowIssue = {
  id: string;
  problem: string;
  skill: string;
  urgency: "low" | "medium" | "high";
  diy_possible: boolean;
  diy_steps: string[];
  price_min: number;
  price_max: number;
  labour: number;
  materials: number;
  catalogRef: {
    problem_name: string;
    typical_min: number;
    typical_max: number;
    avg_duration_mins: number;
  } | null;
};

const timeSlots = [
  "Today, 4:00 PM – 6:00 PM",
  "Tomorrow, 10:00 AM – 12:00 PM",
  "Tomorrow, 2:00 PM – 4:00 PM",
  "Tomorrow, 5:00 PM – 7:00 PM",
];

function CollapsibleStep({
  stepNumber,
  title,
  completed,
  open,
  onToggle,
  summary,
  children,
}: {
  stepNumber: number;
  title: string;
  completed: boolean;
  open: boolean;
  onToggle: () => void;
  summary?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-cream/60"
      >
        <div className="flex items-center gap-3">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
              completed
                ? "bg-green text-white"
                : "bg-ink/10 text-ink/60"
            }`}
          >
            {completed ? "✓" : stepNumber}
          </span>
          <div>
            <p className="text-sm font-black text-ink sm:text-base">
              Step {stepNumber}: {title}
            </p>
            {summary && (
              <p className="text-xs text-ink/60">{summary}</p>
            )}
          </div>
        </div>
        <span className="text-xs font-bold text-ink/50">
          {open ? "Hide" : "Show"}
        </span>
      </button>
      <div
        className={open ? "border-t border-ink/10 px-5 py-5" : "hidden"}
        aria-hidden={!open}
      >
        {children}
      </div>
    </Card>
  );
}

export function CustomerJobFlow({
  jobId,
  initialStatus,
  finalAmount,
  priceMin,
  priceMax,
  cityName,
  lat,
  lng,
  initialProviderId,
  initialProviderName,
  bookedSlot,
  bookedAddress,
  bookedNotes,
  issues,
  initialEvents,
  realtimeUrl,
  realtimeKey,
}: {
  jobId: string;
  initialStatus: string;
  finalAmount: number | null;
  priceMin: number | null;
  priceMax: number | null;
  cityName?: string;
  lat?: number;
  lng?: number;
  initialProviderId?: string | null;
  initialProviderName?: string | null;
  bookedSlot?: string | null;
  bookedAddress?: string | null;
  bookedNotes?: string | null;
  issues: FlowIssue[];
  initialEvents: AgentEventItem[];
  realtimeUrl?: string;
  realtimeKey?: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [amount, setAmount] = useState<number | null>(finalAmount);
  const [selectedProvider, setSelectedProvider] = useState<{
    id: string;
    name: string;
  } | null>(
    initialProviderId
      ? { id: initialProviderId, name: initialProviderName || "Assigned provider" }
      : null
  );

  const [slot, setSlot] = useState(bookedSlot || timeSlots[0]);
  const [address, setAddress] = useState(bookedAddress || cityName || "");
  const [notes, setNotes] = useState(bookedNotes || "");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");

  const isPostMatched = [
    "matched",
    "requested",
    "accepted",
    "on_the_way",
    "in_progress",
    "completed",
    "closed",
  ].includes(status);
  const isPostRequested = [
    "requested",
    "accepted",
    "on_the_way",
    "in_progress",
    "completed",
    "closed",
  ].includes(status);
  const isCompleted = status === "completed" || status === "closed";

  const initialOpen = () => {
    if (isPostRequested) return 6;
    if (status === "matched" || status === "declined") return 4;
    return 3;
  };
  const [openStep, setOpenStep] = useState<number>(initialOpen);

  const diyIssues = issues.filter((issue) => issue.diy_possible);

  async function moveToStatus(nextStatus: "matched" | "closed") {
    setActionLoading(true);
    setActionError("");
    try {
      const res = await fetch(`/api/jobs/${jobId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(msg || "Could not update job status.");
      }
      const nextResolvedStatus = data.status || nextStatus;
      setStatus(nextResolvedStatus);
      if (nextStatus === "matched") {
        setOpenStep(nextResolvedStatus === "matched" ? 4 : 6);
      } else {
        setOpenStep(6);
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update job status."
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleConfirmBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProvider?.id) {
      setActionError("Select a provider in Step 4 before confirming.");
      setOpenStep(4);
      return;
    }
    setActionLoading(true);
    setActionError("");
    try {
      const res = await fetch(`/api/jobs/${jobId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "requested",
          providerId: selectedProvider.id,
          bookedSlot: slot,
          bookedAddress: address,
          bookedNotes: notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.details ? `${data.error}: ${data.details}` : data.error;
        throw new Error(msg || "Could not confirm booking.");
      }
      setStatus(data.status || "requested");
      setOpenStep(6);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not confirm booking."
      );
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="space-y-4">
        {/* Step 1: Diagnosis */}
        <CollapsibleStep
          stepNumber={1}
          title="Diagnosis"
          completed={issues.length > 0}
          open={openStep === 1}
          onToggle={() => setOpenStep(openStep === 1 ? 0 : 1)}
          summary={
            issues.length > 0
              ? `${issues.length} ${issues.length === 1 ? "issue" : "issues"} identified`
              : "Pending diagnosis"
          }
        >
          {issues.length === 0 ? (
            <p className="text-sm text-ink/60">
              Diagnosis details are not available yet.
            </p>
          ) : (
            <div className="space-y-3">
              {issues.map((issue) => (
                <div
                  key={issue.id}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-cream p-4"
                >
                  <div>
                    <Badge
                      tone={
                        issue.urgency === "high"
                          ? "coral"
                          : issue.urgency === "low"
                            ? "gray"
                            : "green"
                      }
                    >
                      {issue.urgency} urgency
                    </Badge>
                    <p className="mt-2 font-bold text-ink">{issue.problem}</p>
                  </div>
                  <Badge tone="gray">Skill: {issue.skill}</Badge>
                </div>
              ))}
            </div>
          )}
        </CollapsibleStep>

        {/* Step 2: Price estimate */}
        <CollapsibleStep
          stepNumber={2}
          title="Price estimate"
          completed={issues.length > 0}
          open={openStep === 2}
          onToggle={() => setOpenStep(openStep === 2 ? 0 : 2)}
          summary={
            priceMin != null && priceMax != null
              ? `₹${priceMin.toLocaleString("en-IN")}–₹${priceMax.toLocaleString("en-IN")} estimated`
              : "Estimated range"
          }
        >
          <div className="space-y-4">
            {issues.map((issue) => (
              <div key={issue.id} className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-cream p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink/50">
                    Estimated by AI
                  </p>
                  <p className="mt-1 text-2xl font-black">
                    ₹{issue.price_min.toLocaleString("en-IN")}–₹
                    {issue.price_max.toLocaleString("en-IN")}
                  </p>
                  <div className="mt-2 flex gap-4 text-xs text-ink/60">
                    <span>Labour: ₹{issue.labour.toLocaleString("en-IN")}</span>
                    <span>
                      Materials: ₹{issue.materials.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-green/15 bg-mint/50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-green">
                    Typical range from our price guide
                  </p>
                  {issue.catalogRef ? (
                    <>
                      <p className="mt-1 text-2xl font-black text-ink">
                        ₹{issue.catalogRef.typical_min.toLocaleString("en-IN")}–₹
                        {issue.catalogRef.typical_max.toLocaleString("en-IN")}
                      </p>
                      <p className="mt-1 text-xs text-ink/70">
                        {issue.catalogRef.problem_name} · ~
                        {issue.catalogRef.avg_duration_mins} mins
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-ink/65">
                      Standard Indian market rate for {issue.skill}.
                    </p>
                  )}
                  <p className="mt-1 text-xs font-semibold text-ink/60">
                    Final price is confirmed by the provider
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CollapsibleStep>

        {/* Step 3: DIY or Pro */}
        <CollapsibleStep
          stepNumber={3}
          title="DIY or Pro"
          completed={isPostMatched}
          open={openStep === 3}
          onToggle={() => setOpenStep(openStep === 3 ? 0 : 3)}
          summary={
            isPostMatched
              ? "Proceeding with a verified pro"
              : diyIssues.length > 0
                ? "DIY steps available or book a pro"
                : "Ready to match with nearby pros"
          }
        >
          {diyIssues.length > 0 ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-green/20 bg-mint p-4">
                <p className="font-black text-green">You can fix this yourself</p>
                {diyIssues.map((issue) => (
                  <div key={issue.id} className="mt-3">
                    {issue.diy_steps.length > 0 && (
                      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink/80">
                        {issue.diy_steps.map((step, idx) => (
                          <li key={`${issue.id}-${idx}`}>{step}</li>
                        ))}
                      </ol>
                    )}
                  </div>
                ))}
              </div>
              {!isPostMatched && !isCompleted && (
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => moveToStatus("closed")}
                    className="flex-1"
                  >
                    {actionLoading ? "Updating..." : "I fixed it"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={actionLoading}
                    onClick={() => moveToStatus("matched")}
                    className="flex-1"
                  >
                    {actionLoading ? "Finding pros..." : "I still need a pro"}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-ink/70">
                This issue is best handled by a trained technician.
              </p>
              {!isPostMatched && !isCompleted && (
                <Button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => moveToStatus("matched")}
                >
                  Find a verified pro
                </Button>
              )}
            </div>
          )}
          {actionError && openStep === 3 && (
            <p className="mt-3 text-sm font-bold text-red-600">{actionError}</p>
          )}
        </CollapsibleStep>

        {/* Step 4: Choose provider */}
        <CollapsibleStep
          stepNumber={4}
          title="Choose provider"
          completed={Boolean(selectedProvider) || isPostRequested}
          open={openStep === 4}
          onToggle={() => setOpenStep(openStep === 4 ? 0 : 4)}
          summary={
            selectedProvider
              ? `Selected: ${selectedProvider.name}`
              : isPostMatched
                ? "Pick from nearby verified pros"
                : "Finish Step 3 first"
          }
        >
          {!isPostMatched ? (
            <p className="text-sm text-ink/60">
              Complete Step 3 (DIY or Pro) before choosing a provider.
            </p>
          ) : (
            <ProviderMatches
              jobId={jobId}
              cityName={cityName}
              lat={lat}
              lng={lng}
              selectedProviderId={selectedProvider?.id}
              onSelectProvider={(provider) => {
                setSelectedProvider(provider);
                setOpenStep(5);
              }}
              issues={issues.map((issue) => ({
                skill: issue.skill,
                price_min: issue.price_min,
                price_max: issue.price_max,
              }))}
            />
          )}
        </CollapsibleStep>

        {/* Step 5: Confirm booking */}
        <CollapsibleStep
          stepNumber={5}
          title="Confirm booking"
          completed={isPostRequested}
          open={openStep === 5}
          onToggle={() => setOpenStep(openStep === 5 ? 0 : 5)}
          summary={
            isPostRequested
              ? `Booked${slot ? ` · ${slot}` : ""}`
              : selectedProvider
                ? `Ready to book ${selectedProvider.name}`
                : "Select a provider in Step 4 first"
          }
        >
          {!selectedProvider ? (
            <p className="text-sm text-ink/60">
              Select a provider in Step 4 to confirm your slot and address.
            </p>
          ) : (
            <form className="space-y-4" onSubmit={handleConfirmBooking}>
              <div className="rounded-xl bg-cream p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-ink/50">
                  Booking summary
                </p>
                <p className="mt-1 font-bold text-ink">
                  Provider: {selectedProvider.name}
                </p>
                {priceMin != null && priceMax != null && (
                  <p className="text-sm text-ink/70">
                    Estimated price: ₹{priceMin.toLocaleString("en-IN")}–₹
                    {priceMax.toLocaleString("en-IN")} (final price confirmed by
                    provider)
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="booking-slot"
                  className="mb-1.5 block text-sm font-bold"
                >
                  Date & time slot
                </label>
                <select
                  id="booking-slot"
                  value={slot}
                  disabled={isPostRequested || actionLoading}
                  onChange={(e) => setSlot(e.target.value)}
                  className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
                >
                  {timeSlots.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="booking-address"
                  className="mb-1.5 block text-sm font-bold"
                >
                  Service address
                </label>
                <input
                  id="booking-address"
                  type="text"
                  required
                  value={address}
                  disabled={isPostRequested || actionLoading}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Flat no, street, landmark, city"
                  className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
                />
              </div>

              <div>
                <label
                  htmlFor="booking-notes"
                  className="mb-1.5 block text-sm font-bold"
                >
                  Notes for provider (optional)
                </label>
                <textarea
                  id="booking-notes"
                  rows={2}
                  value={notes}
                  disabled={isPostRequested || actionLoading}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code, floor, or spare parts note..."
                  className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm outline-none focus:border-green"
                />
              </div>

              {actionError && openStep === 5 && (
                <p className="text-sm font-bold text-red-600">{actionError}</p>
              )}

              {!isPostRequested && (
                <Button type="submit" disabled={actionLoading}>
                  {actionLoading ? "Confirming..." : "Confirm booking"}
                </Button>
              )}
            </form>
          )}
        </CollapsibleStep>

        {/* Step 6: Live tracking */}
        <CollapsibleStep
          stepNumber={6}
          title="Live tracking"
          completed={isCompleted}
          open={openStep === 6}
          onToggle={() => setOpenStep(openStep === 6 ? 0 : 6)}
          summary={
            isPostRequested
              ? `Current state: ${status.replace(/_/g, " ")}`
              : "Confirm your booking in Step 5 to start live tracking"
          }
        >
          <div className="space-y-4">
            <JobStatusStepper
              jobId={jobId}
              initialStatus={status}
              finalAmount={amount}
              realtimeUrl={realtimeUrl}
              realtimeKey={realtimeKey}
              onStatusUpdate={(nextStatus, nextAmt) => {
                setStatus(nextStatus);
                setAmount(nextAmt);
              }}
            />

            {isPostRequested && (
              <div className="rounded-xl bg-cream p-4 text-sm text-ink/75">
                <p className="font-bold text-ink">Confirmed booking details</p>
                {slot && <p className="mt-1">Slot: {slot}</p>}
                {address && <p>Address: {address}</p>}
                {notes && <p>Notes: {notes}</p>}
              </div>
            )}

            {isCompleted && <FollowupDemo jobId={jobId} />}
          </div>
        </CollapsibleStep>
      </div>

      <div className="lg:sticky lg:top-24">
        <AgentTimeline
          jobId={jobId}
          initialEvents={initialEvents}
          realtimeUrl={realtimeUrl}
          realtimeKey={realtimeKey}
        />
      </div>
    </div>
  );
}
