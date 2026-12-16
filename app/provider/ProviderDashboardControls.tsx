"use client";

import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";

type ProviderOption = {
  id: string;
  name: string;
};

export function ProviderSelector({
  providers,
  selectedId,
}: {
  providers: ProviderOption[];
  selectedId: string;
}) {
  const router = useRouter();

  return (
    <Card className="p-4">
      <label htmlFor="provider-selector" className="block text-xs font-bold text-ink/50">
        Demo provider
      </label>
      <select
        id="provider-selector"
        value={selectedId}
        onChange={(event) => router.push(`/provider?providerId=${event.target.value}`)}
        className="mt-2 w-full rounded-xl border border-ink/10 bg-cream px-3 py-2 text-sm font-bold outline-none focus:border-green"
      >
        {providers.map((provider) => (
          <option key={provider.id} value={provider.id}>
            {provider.name}
          </option>
        ))}
      </select>
    </Card>
  );
}
