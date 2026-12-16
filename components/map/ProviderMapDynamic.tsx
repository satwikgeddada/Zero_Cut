"use client";

import dynamic from "next/dynamic";
import type { NearbyProvider } from "./ProviderMap";

export type { NearbyProvider };

export const ProviderMapDynamic = dynamic(
  () => import("./ProviderMap").then((mod) => mod.ProviderMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-80 place-items-center rounded-2xl border border-ink/10 bg-cream text-sm font-semibold text-ink/60">
        Loading map...
      </div>
    ),
  }
);
