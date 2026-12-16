export type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
  cached: boolean;
  query: string;
};

type CacheEntry = {
  lat: number;
  lng: number;
  displayName: string;
  expiresAt: number;
};

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_NOMINATIM_INTERVAL_MS = 1000;
const NOMINATIM_USER_AGENT =
  "ZeroCutHomeServices/1.0 (https://zerocut.local; support@zerocut.local)";

const globalForGeocode = globalThis as typeof globalThis & {
  __zerocutGeocodeCache?: Map<string, CacheEntry>;
  __zerocutGeocodeQueue?: Promise<void>;
  __zerocutLastNominatimAt?: number;
};

function getCache() {
  if (!globalForGeocode.__zerocutGeocodeCache) {
    globalForGeocode.__zerocutGeocodeCache = new Map();
  }
  return globalForGeocode.__zerocutGeocodeCache;
}

async function scheduleNominatimRequest<T>(task: () => Promise<T>): Promise<T> {
  const prevQueue = globalForGeocode.__zerocutGeocodeQueue || Promise.resolve();
  let releaseQueue!: () => void;
  const currentSlot = new Promise<void>((resolve) => {
    releaseQueue = resolve;
  });
  globalForGeocode.__zerocutGeocodeQueue = prevQueue.then(() => currentSlot);

  await prevQueue;
  try {
    const now = Date.now();
    const last = globalForGeocode.__zerocutLastNominatimAt || 0;
    const waitMs = Math.max(0, MIN_NOMINATIM_INTERVAL_MS - (now - last));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    globalForGeocode.__zerocutLastNominatimAt = Date.now();
    return await task();
  } finally {
    releaseQueue();
  }
}

async function queryNominatim(query: string, indiaOnly: boolean) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  if (indiaOnly) {
    url.searchParams.set("countrycodes", "in");
  }

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent": NOMINATIM_USER_AGENT,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Nominatim responded with status ${response.status}`);
  }

  const results = (await response.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
  }>;

  const first = results[0];
  if (!first) return null;

  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return {
    lat,
    lng,
    displayName: first.display_name || query,
  };
}

export async function geocodeLocation(
  rawQuery: string
): Promise<GeocodeResult | null> {
  const query = rawQuery.trim();
  if (!query) return null;

  const cacheKey = query.toLowerCase();
  const cache = getCache();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      lat: cached.lat,
      lng: cached.lng,
      displayName: cached.displayName,
      cached: true,
      query,
    };
  }

  const result = await scheduleNominatimRequest(async () => {
    const inIndia = await queryNominatim(query, true);
    if (inIndia) return inIndia;
    return await queryNominatim(query, false);
  });

  if (!result) return null;

  cache.set(cacheKey, {
    lat: result.lat,
    lng: result.lng,
    displayName: result.displayName,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return {
    lat: result.lat,
    lng: result.lng,
    displayName: result.displayName,
    cached: false,
    query,
  };
}
