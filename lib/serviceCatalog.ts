import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { categories as demoCategories } from "@/lib/demoSeed";

type SupabaseClient = ReturnType<typeof createSupabaseServerClient>;

export type CatalogSeedItem = {
  categorySlug: string;
  problemName: string;
  typicalMin: number;
  typicalMax: number;
  avgDurationMins: number;
  diyPossible: boolean;
  featured?: boolean;
};

export type ServiceCatalogItem = {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  problem_name: string;
  typical_min: number;
  typical_max: number;
  avg_duration_mins: number;
  diy_possible: boolean;
};

export const serviceCatalogSeed: CatalogSeedItem[] = [
  { categorySlug: "plumbing", problemName: "Leaking tap", typicalMin: 300, typicalMax: 600, avgDurationMins: 30, diyPossible: true, featured: true },
  { categorySlug: "plumbing", problemName: "Clogged drain", typicalMin: 400, typicalMax: 900, avgDurationMins: 45, diyPossible: true, featured: true },
  { categorySlug: "plumbing", problemName: "Toilet flush tank repair", typicalMin: 400, typicalMax: 900, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "plumbing", problemName: "Burst or leaking pipe joint", typicalMin: 500, typicalMax: 1300, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "plumbing", problemName: "Washbasin or sink installation", typicalMin: 700, typicalMax: 1600, avgDurationMins: 90, diyPossible: false },
  { categorySlug: "plumbing", problemName: "Overhead water tank cleaning", typicalMin: 800, typicalMax: 1800, avgDurationMins: 90, diyPossible: false },
  { categorySlug: "plumbing", problemName: "Jet spray or health faucet replacement", typicalMin: 300, typicalMax: 650, avgDurationMins: 30, diyPossible: true },

  { categorySlug: "electrical", problemName: "Tripped MCB", typicalMin: 200, typicalMax: 400, avgDurationMins: 30, diyPossible: true, featured: true },
  { categorySlug: "electrical", problemName: "Ceiling fan repair", typicalMin: 300, typicalMax: 700, avgDurationMins: 45, diyPossible: false, featured: true },
  { categorySlug: "electrical", problemName: "Switchboard repair", typicalMin: 300, typicalMax: 600, avgDurationMins: 45, diyPossible: false, featured: true },
  { categorySlug: "electrical", problemName: "Ceiling fan installation", typicalMin: 450, typicalMax: 900, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "electrical", problemName: "Inverter or UPS wiring check", typicalMin: 500, typicalMax: 1200, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "electrical", problemName: "Short circuit fault tracing", typicalMin: 600, typicalMax: 1500, avgDurationMins: 75, diyPossible: false },
  { categorySlug: "electrical", problemName: "Tube light or LED panel replacement", typicalMin: 250, typicalMax: 550, avgDurationMins: 30, diyPossible: true },

  { categorySlug: "ac-repair", problemName: "AC service", typicalMin: 500, typicalMax: 900, avgDurationMins: 60, diyPossible: false, featured: true },
  { categorySlug: "ac-repair", problemName: "AC gas refill", typicalMin: 2200, typicalMax: 3500, avgDurationMins: 90, diyPossible: false, featured: true },
  { categorySlug: "ac-repair", problemName: "AC not cooling diagnosis", typicalMin: 500, typicalMax: 1200, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "ac-repair", problemName: "AC foam jet deep service", typicalMin: 600, typicalMax: 1100, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "ac-repair", problemName: "AC water leakage fix", typicalMin: 450, typicalMax: 1000, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "ac-repair", problemName: "Split AC installation", typicalMin: 1400, typicalMax: 2500, avgDurationMins: 120, diyPossible: false },

  { categorySlug: "cleaning", problemName: "Deep cleaning 2BHK", typicalMin: 2500, typicalMax: 4500, avgDurationMins: 240, diyPossible: false },
  { categorySlug: "cleaning", problemName: "Bathroom deep cleaning", typicalMin: 500, typicalMax: 1200, avgDurationMins: 60, diyPossible: true },
  { categorySlug: "cleaning", problemName: "Kitchen deep cleaning", typicalMin: 900, typicalMax: 2200, avgDurationMins: 120, diyPossible: false },
  { categorySlug: "cleaning", problemName: "Sofa shampooing per 3-seater", typicalMin: 600, typicalMax: 1400, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "cleaning", problemName: "Balcony and window glass cleaning", typicalMin: 450, typicalMax: 1000, avgDurationMins: 60, diyPossible: true },
  { categorySlug: "cleaning", problemName: "Mattress sanitization and vacuuming", typicalMin: 500, typicalMax: 1100, avgDurationMins: 60, diyPossible: false },

  { categorySlug: "carpentry", problemName: "Carpenter door repair", typicalMin: 400, typicalMax: 900, avgDurationMins: 45, diyPossible: true },
  { categorySlug: "carpentry", problemName: "Cupboard handle or channel fix", typicalMin: 450, typicalMax: 1000, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "carpentry", problemName: "Bed frame creak or leg repair", typicalMin: 600, typicalMax: 1400, avgDurationMins: 75, diyPossible: false },
  { categorySlug: "carpentry", problemName: "Curtain rod and blind mounting", typicalMin: 350, typicalMax: 750, avgDurationMins: 45, diyPossible: true },
  { categorySlug: "carpentry", problemName: "Modular kitchen drawer alignment", typicalMin: 500, typicalMax: 1200, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "carpentry", problemName: "Door lock replacement", typicalMin: 450, typicalMax: 1100, avgDurationMins: 45, diyPossible: false },

  { categorySlug: "pest-control", problemName: "Pest control per room", typicalMin: 800, typicalMax: 1500, avgDurationMins: 60, diyPossible: false, featured: true },
  { categorySlug: "pest-control", problemName: "Cockroach gel treatment", typicalMin: 600, typicalMax: 1200, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "pest-control", problemName: "Termite anti-drill treatment", typicalMin: 2200, typicalMax: 5500, avgDurationMins: 150, diyPossible: false },
  { categorySlug: "pest-control", problemName: "Bed bug spray treatment", typicalMin: 1200, typicalMax: 2800, avgDurationMins: 90, diyPossible: false },
  { categorySlug: "pest-control", problemName: "Mosquito fogging and control", typicalMin: 600, typicalMax: 1300, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "pest-control", problemName: "Rodent entry proofing and baiting", typicalMin: 700, typicalMax: 1600, avgDurationMins: 60, diyPossible: false },

  { categorySlug: "painting", problemName: "Wall painting per room", typicalMin: 3000, typicalMax: 6000, avgDurationMins: 360, diyPossible: false, featured: true },
  { categorySlug: "painting", problemName: "Damp wall waterproofing coat", typicalMin: 1500, typicalMax: 3500, avgDurationMins: 150, diyPossible: false },
  { categorySlug: "painting", problemName: "Ceiling touch-up and putty repair", typicalMin: 900, typicalMax: 2000, avgDurationMins: 120, diyPossible: false },
  { categorySlug: "painting", problemName: "Door and grill enamel painting", typicalMin: 700, typicalMax: 1600, avgDurationMins: 90, diyPossible: true },
  { categorySlug: "painting", problemName: "Texture accent wall painting", typicalMin: 2500, typicalMax: 5500, avgDurationMins: 240, diyPossible: false },
  { categorySlug: "painting", problemName: "Exterior balcony repainting", typicalMin: 1800, typicalMax: 4000, avgDurationMins: 180, diyPossible: false },

  { categorySlug: "appliance-repair", problemName: "Geyser repair", typicalMin: 500, typicalMax: 1200, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "appliance-repair", problemName: "Washing machine not draining", typicalMin: 550, typicalMax: 1400, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "appliance-repair", problemName: "Refrigerator not cooling", typicalMin: 600, typicalMax: 1800, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "appliance-repair", problemName: "RO water purifier filter change", typicalMin: 700, typicalMax: 1800, avgDurationMins: 45, diyPossible: false },
  { categorySlug: "appliance-repair", problemName: "Microwave oven not heating", typicalMin: 550, typicalMax: 1500, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "appliance-repair", problemName: "Chimney suction cleaning and repair", typicalMin: 600, typicalMax: 1400, avgDurationMins: 60, diyPossible: false },

  { categorySlug: "cooking", problemName: "Cook per day", typicalMin: 600, typicalMax: 1200, avgDurationMins: 120, diyPossible: false, featured: true },
  { categorySlug: "cooking", problemName: "Party or family lunch chef", typicalMin: 1500, typicalMax: 3500, avgDurationMins: 240, diyPossible: false },
  { categorySlug: "cooking", problemName: "Monthly home cook trial visit", typicalMin: 400, typicalMax: 800, avgDurationMins: 60, diyPossible: false },
  { categorySlug: "cooking", problemName: "Tiffin meal prep for 4", typicalMin: 550, typicalMax: 1100, avgDurationMins: 90, diyPossible: false },
  { categorySlug: "cooking", problemName: "Festival sweets and snacks cook", typicalMin: 1200, typicalMax: 2600, avgDurationMins: 180, diyPossible: false },
  { categorySlug: "cooking", problemName: "Senior care dietary home cook", typicalMin: 700, typicalMax: 1300, avgDurationMins: 120, diyPossible: false },

  { categorySlug: "gardening", problemName: "Balcony plant repotting and pruning", typicalMin: 450, typicalMax: 1000, avgDurationMins: 60, diyPossible: true },
  { categorySlug: "gardening", problemName: "Lawn mowing and garden cleanup", typicalMin: 700, typicalMax: 1600, avgDurationMins: 90, diyPossible: false },
  { categorySlug: "gardening", problemName: "Terrace kitchen garden setup", typicalMin: 1500, typicalMax: 3500, avgDurationMins: 150, diyPossible: false },
  { categorySlug: "gardening", problemName: "Drip irrigation kit installation", typicalMin: 900, typicalMax: 2200, avgDurationMins: 90, diyPossible: false },
  { categorySlug: "gardening", problemName: "Organic pest spray for plants", typicalMin: 400, typicalMax: 900, avgDurationMins: 45, diyPossible: true },
  { categorySlug: "gardening", problemName: "Tree branch trimming", typicalMin: 800, typicalMax: 2000, avgDurationMins: 90, diyPossible: false },
];

export async function ensureServiceCatalogSeed(supabase: SupabaseClient) {
  await supabase
    .from("categories")
    .upsert(
      demoCategories.map(([name, slug]) => ({ name, slug })),
      { onConflict: "slug" }
    );

  const { count, error: countError } = await supabase
    .from("service_catalog")
    .select("id", { count: "exact", head: true });

  if (countError) {
    return { error: countError };
  }
  if ((count || 0) >= 60) {
    return { error: null };
  }

  const { data: categoryRows, error: catError } = await supabase
    .from("categories")
    .select("id, slug");

  if (catError || !categoryRows) {
    return { error: catError };
  }

  const slugToId = new Map(categoryRows.map((c) => [c.slug, c.id]));
  const rows = serviceCatalogSeed
    .map((item) => {
      const categoryId = slugToId.get(item.categorySlug);
      if (!categoryId) return null;
      return {
        category_id: categoryId,
        problem_name: item.problemName,
        typical_min: item.typicalMin,
        typical_max: item.typicalMax,
        avg_duration_mins: item.avgDurationMins,
        diy_possible: item.diyPossible,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const { error: upsertError } = await supabase
    .from("service_catalog")
    .upsert(rows, { onConflict: "problem_name" });

  return { error: upsertError };
}

export async function fetchServiceCatalog(
  supabase: SupabaseClient,
  filters?: { q?: string; category?: string }
): Promise<{ items: ServiceCatalogItem[]; error: { message: string; code?: string } | null }> {
  const seedResult = await ensureServiceCatalogSeed(supabase);
  if (seedResult.error) {
    return { items: [], error: seedResult.error };
  }

  const { data, error } = await supabase
    .from("service_catalog")
    .select("id, category_id, problem_name, typical_min, typical_max, avg_duration_mins, diy_possible, categories(id, name, slug)")
    .order("problem_name");

  if (error) {
    return { items: [], error };
  }

  const normalizedQuery = (filters?.q || "").trim().toLowerCase();
  const normalizedCategory = (filters?.category || "").trim().toLowerCase();

  const items: ServiceCatalogItem[] = (data || [])
    .map((row) => {
      const catRelation = row.categories as
        | { id: string; name: string; slug: string }[]
        | { id: string; name: string; slug: string }
        | null
        | undefined;
      const category = Array.isArray(catRelation) ? catRelation[0] : catRelation;
      return {
        id: row.id,
        category_id: row.category_id,
        category_name: category?.name || "General",
        category_slug: category?.slug || "general",
        problem_name: row.problem_name,
        typical_min: row.typical_min,
        typical_max: row.typical_max,
        avg_duration_mins: row.avg_duration_mins,
        diy_possible: row.diy_possible,
      };
    })
    .filter((item) => {
      if (
        normalizedCategory &&
        normalizedCategory !== "all" &&
        item.category_slug.toLowerCase() !== normalizedCategory &&
        item.category_id.toLowerCase() !== normalizedCategory
      ) {
        return false;
      }
      if (
        normalizedQuery &&
        !item.problem_name.toLowerCase().includes(normalizedQuery) &&
        !item.category_name.toLowerCase().includes(normalizedQuery)
      ) {
        return false;
      }
      return true;
    });

  return { items, error: null };
}

export function matchCatalogItemForIssue(
  catalog: ServiceCatalogItem[],
  issueProblem: string,
  issueSkill: string,
  description?: string
): ServiceCatalogItem | null {
  if (catalog.length === 0) return null;

  const haystack = `${issueProblem} ${description || ""}`.toLowerCase();
  const exactOrSubstring = catalog.find((item) =>
    haystack.includes(item.problem_name.toLowerCase())
  );
  if (exactOrSubstring) return exactOrSubstring;

  const stopWords = new Set(["and", "or", "the", "per", "not", "for", "with", "home", "fix", "repair"]);
  const words = (text: string) =>
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));

  const issueWords = new Set(words(haystack));
  let best: { item: ServiceCatalogItem; score: number } | null = null;
  for (const item of catalog) {
    const itemWords = words(item.problem_name);
    let overlap = itemWords.filter((w) => issueWords.has(w)).length;
    if (item.category_slug === issueSkill) overlap += 0.5;
    if (overlap >= 1 && (!best || overlap > best.score)) {
      best = { item, score: overlap };
    }
  }
  if (best) return best.item;

  const sameSkillItems = catalog.filter((item) => item.category_slug === issueSkill);
  if (sameSkillItems.length > 0) {
    return sameSkillItems[0];
  }

  return null;
}
