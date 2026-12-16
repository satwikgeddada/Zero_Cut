"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type City = { id: string; name: string };
type Category = { id: string; name: string; slug: string };

export default function ProviderOnboardingPage() {
  const router = useRouter();
  const [cities, setCities] = useState<City[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cityName, setCityName] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [lat, setLat] = useState<number>();
  const [lng, setLng] = useState<number>();
  const [radius, setRadius] = useState(10);
  const [price, setPrice] = useState(500);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/cities").then((response) => response.json()),
      fetch("/api/categories").then((response) => response.json()),
    ]).then(([cityData, categoryData]) => {
      setCities(cityData.cities || []);
      setCategories(categoryData.categories || []);
    });
  }, []);

  function useLocation() {
    if (!navigator.geolocation) {
      setError("Location is not supported by this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude);
        setLng(position.coords.longitude);
        setError("");
      },
      () => setError("Could not access your location.")
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!cityName.trim()) {
      setError("Enter your city.");
      return;
    }
    if (skills.length === 0) {
      setError("Select at least one skill.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/provider/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          cityName,
          skills,
          lat,
          lng,
          serviceRadiusKm: radius,
          pricePerVisit: price,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      router.push("/provider/subscription");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save onboarding.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Badge tone="green">Provider onboarding</Badge>
      <h1 className="mt-4 text-3xl font-black">Set up your services</h1>
      <Card className="mt-6 p-5 sm:p-7">
        <form className="space-y-5" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="mb-2 block text-sm font-bold">Business name</label>
              <input id="name" required value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="phone" className="mb-2 block text-sm font-bold">Phone</label>
              <input id="phone" required value={phone} onChange={(event) => setPhone(event.target.value)} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
            </div>
          </div>
          <div>
            <label htmlFor="city" className="mb-2 block text-sm font-bold">City</label>
            <input id="city" required list="city-options" value={cityName} onChange={(event) => setCityName(event.target.value)} placeholder="Type your city" className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
            <datalist id="city-options">
              {cities.map((city) => <option key={city.id} value={city.name} />)}
            </datalist>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-bold">Skills</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {categories.map((category) => (
                <button
                  key={category.slug}
                  type="button"
                  onClick={() =>
                    setSkills((current) =>
                      current.includes(category.slug)
                        ? current.filter((skill) => skill !== category.slug)
                        : [...current, category.slug]
                    )
                  }
                  className={`rounded-xl border px-3 py-3 text-xs font-bold ${
                    skills.includes(category.slug) ? "border-green bg-mint text-green" : "border-ink/10 bg-cream"
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="button" variant="secondary" onClick={useLocation}>
              Use my current location
            </Button>
            {lat != null && lng != null && (
              <Badge tone="green">Location set: {lat.toFixed(3)}, {lng.toFixed(3)}</Badge>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="radius" className="mb-2 block text-sm font-bold">Service radius (km)</label>
              <input id="radius" type="number" min="1" max="100" value={radius} onChange={(event) => setRadius(Number(event.target.value))} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
            </div>
            <div>
              <label htmlFor="price" className="mb-2 block text-sm font-bold">Price per visit (Rs)</label>
              <input id="price" type="number" min="1" value={price} onChange={(event) => setPrice(Number(event.target.value))} className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm" />
            </div>
          </div>
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Saving..." : "Complete onboarding"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
