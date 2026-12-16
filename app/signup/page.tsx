"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function SignupPage() {
  const router = useRouter();
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <Card className="p-5 sm:p-7">
        <h1 className="text-3xl font-black">Create account</h1>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            setError("");
            setLoading(true);
            try {
              const response = await fetch("/api/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password, role, fullName, phone }),
              });
              const data = await response.json();
              if (!response.ok) throw new Error(data.error);
              if (data.sessionReady) {
                router.push(role === "provider" ? "/provider/onboarding" : "/customer/new");
                router.refresh();
              } else {
                router.push("/login");
              }
            } catch (signupError) {
              setError(signupError instanceof Error ? signupError.message : "Could not sign up.");
            } finally {
              setLoading(false);
            }
          }}
        >
          <fieldset>
            <legend className="mb-2 text-sm font-bold">Account role</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["customer", "provider"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRole(option)}
                  className={`rounded-xl border px-3 py-3 text-sm font-bold ${
                    role === option ? "border-green bg-mint text-green" : "border-ink/10 bg-cream"
                  }`}
                >
                  {option === "customer" ? "Customer" : "Service Provider"}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="fullName" className="mb-2 block text-sm font-bold">Full name</label>
            <input id="fullName" required value={fullName} onChange={(event) => setFullName(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
          </div>
          <div>
            <label htmlFor="phone" className="mb-2 block text-sm font-bold">Phone</label>
            <input id="phone" value={phone} onChange={(event) => setPhone(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
          </div>
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-bold">Email</label>
            <input id="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-bold">Password</label>
            <input id="password" type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
          </div>
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Creating account..." : "Sign up"}
          </Button>
        </form>
        <p className="mt-5 text-center text-sm text-ink/60">
          Already have an account? <a href="/login" className="font-bold text-green">Log in</a>
        </p>
      </Card>
    </main>
  );
}
