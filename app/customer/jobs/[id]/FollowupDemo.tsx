"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function FollowupDemo({ jobId }: { jobId: string }) {
  const [started, setStarted] = useState(false);
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submitAnswer(nextAnswer: "yes" | "no") {
    setLoading(true);
    setAnswer(nextAnswer);
    setMessage("");

    try {
      const response = await fetch("/api/followups/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          response: nextAnswer,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not save the follow-up.");
      }

      setMessage(
        nextAnswer === "yes"
          ? "Thanks for confirming. Your issue is marked as fixed."
          : "Issue flagged: the provider has been alerted and their trust score updated."
      );
    } catch (followupError) {
      setMessage(
        followupError instanceof Error
          ? followupError.message
          : "Could not save the follow-up."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-5">
      {!started ? (
        <Button type="button" variant="secondary" onClick={() => setStarted(true)}>
          Simulate 7 days later
        </Button>
      ) : (
        <div>
          <Badge tone="gray">7-day follow-up agent</Badge>
          <h2 className="mt-3 text-xl font-black">Is your issue fixed?</h2>
          {!answer ? (
            <div className="mt-4 space-y-3">
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={loading}
                placeholder="Optional comment about the repair..."
                className="w-full rounded-xl border border-ink/10 bg-cream px-3 py-2 text-sm outline-none focus:border-green"
              />
              <div className="flex gap-3">
                <Button
                  type="button"
                  disabled={loading}
                  onClick={() => submitAnswer("yes")}
                >
                  Yes
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={loading}
                  onClick={() => submitAnswer("no")}
                >
                  No
                </Button>
              </div>
            </div>
          ) : (
            <p
              className={`mt-4 text-sm font-bold ${
                answer === "no" ? "text-red-600" : "text-green"
              }`}
            >
              {message}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
