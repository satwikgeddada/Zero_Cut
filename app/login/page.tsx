"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <Card className="p-5 sm:p-7">
        <h1 className="text-3xl font-black">Log in</h1>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setLoading(true);
            try {
              const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
              });
              const data = await response.json();
              if (!response.ok) throw new Error(data.error);
              router.push(data.destination);
              router.refresh();
            } catch (loginError) {
              setError(loginError instanceof Error ? loginError.message : "Could not log in.");
            } finally {
              setLoading(false);
            }
          }}
        >
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-bold">Email</label>
            <input id="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-bold">Password</label>
            <input id="password" type="password" required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
          </div>
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Logging in..." : "Log in"}
          </Button>
        </form>
        <p className="mt-5 text-center text-sm text-ink/60">
          No account? <a href="/signup" className="font-bold text-green">Sign up</a>
        </p>
      </Card>
    </main>
  );
}
