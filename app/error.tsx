"use client";

import { Button } from "@/components/ui/Button";

export default function ErrorPage({
  reset,
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 text-center">
      <h1 className="text-2xl font-black">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink/60">
        Please try again.
      </p>
      <Button type="button" onClick={reset} className="mt-5">
        Retry
      </Button>
    </main>
  );
}
