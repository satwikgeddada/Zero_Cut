"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { ServiceCatalogItem } from "@/lib/serviceCatalog";

type CategoryOption = {
  id: string;
  name: string;
  slug: string;
};

export function PriceGuideClient({
  items,
  categories,
  isProviderView = false,
}: {
  items: ServiceCatalogItem[];
  categories: CategoryOption[];
  isProviderView?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [providerMode, setProviderMode] = useState(isProviderView);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (
        selectedCategory !== "all" &&
        item.category_slug !== selectedCategory
      ) {
        return false;
      }
      if (
        query &&
        !item.problem_name.toLowerCase().includes(query) &&
        !item.category_name.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [items, search, selectedCategory]);

  return (
    <div className="mt-8 space-y-6">
      <Card className="p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_240px]">
          <div>
            <label
              htmlFor="price-search"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink/60"
            >
              Search problem
            </label>
            <input
              id="price-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search e.g. leaking tap, AC gas refill, MCB..."
              className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
            />
          </div>
          <div>
            <label
              htmlFor="price-category"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink/60"
            >
              Category
            </label>
            <select
              id="price-category"
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-2.5 text-sm outline-none focus:border-green"
            >
              <option value="all">All categories ({items.length})</option>
              {categories.map((category) => (
                <option key={category.id} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                selectedCategory === "all"
                  ? "bg-green text-white"
                  : "border border-ink/10 bg-cream text-ink/70"
              }`}
            >
              All
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(category.slug)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  selectedCategory === category.slug
                    ? "bg-green text-white"
                    : "border border-ink/10 bg-cream text-ink/70"
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setProviderMode((v) => !v)}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold ${
              providerMode
                ? "border-green bg-mint text-green"
                : "border-ink/10 bg-cream text-ink/70"
            }`}
          >
            {providerMode ? "Provider quotes: ON" : "Show suggested quote"}
          </button>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink/60">
        <span>
          Showing <strong className="text-ink">{filteredItems.length}</strong>{" "}
          of {items.length} services
        </span>
        <span>Final price is confirmed by the provider</span>
      </div>

      {filteredItems.length === 0 ? (
        <Card className="p-6 text-center text-sm text-ink/60">
          No matching problems found. Try another search term or category.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const suggestedQuote = Math.round(
              (item.typical_min + item.typical_max) / 2
            );
            return (
              <Card key={item.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="gray">{item.category_name}</Badge>
                    {item.diy_possible && <Badge tone="green">DIY friendly</Badge>}
                  </div>
                  <h2 className="mt-3 text-lg font-bold text-ink">
                    {item.problem_name}
                  </h2>
                  <p className="mt-2 text-2xl font-black text-green">
                    ₹{item.typical_min.toLocaleString("en-IN")}–₹
                    {item.typical_max.toLocaleString("en-IN")}
                  </p>
                  {providerMode && (
                    <p className="mt-1 rounded-lg bg-mint px-2.5 py-1 text-xs font-bold text-green">
                      Suggested quote: ₹{suggestedQuote.toLocaleString("en-IN")}{" "}
                      (0% commission kept)
                    </p>
                  )}
                  <p className="mt-1 text-xs text-ink/55">
                    Avg duration: ~{item.avg_duration_mins} mins
                  </p>
                </div>
                <Link
                  href={`/customer/new?problem=${encodeURIComponent(item.problem_name)}`}
                  className="mt-4 inline-flex items-center justify-center rounded-full border border-ink/10 bg-cream px-4 py-2 text-xs font-bold text-ink transition hover:border-green hover:text-green"
                >
                  Request this service
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
