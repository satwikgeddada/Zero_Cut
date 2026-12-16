import { createClient } from "@supabase/supabase-js";

export function createSupabaseServerClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_KEY environment variables."
    );
  }

  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function citySlug(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

export function titleCaseCity(name: string) {
  return name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function resolveCity(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  rawName?: string,
  existingCityId?: string
) {
  if (existingCityId) return existingCityId;

  const name = titleCaseCity(rawName || "");
  if (!name) {
    const { data: fallback } = await supabase
      .from("cities")
      .select("id")
      .limit(1)
      .maybeSingle();
    if (fallback) return fallback.id;
  }

  const { data: found, error: findError } = await supabase
    .from("cities")
    .select("id")
    .ilike("name", name)
    .limit(1)
    .maybeSingle();

  if (findError) {
    console.error("Supabase city lookup failed:", findError);
  }
  if (found?.id) return found.id;

  const slugBase = citySlug(name);
  const { data: inserted, error: insertError } = await supabase
    .from("cities")
    .insert({
      name,
      slug: `${slugBase || "city"}-${Date.now().toString(36)}`,
    })
    .select("id")
    .maybeSingle();

  if (insertError) {
    console.error("Supabase city insert failed:", insertError);
  }
  if (inserted?.id) return inserted.id;

  const { data: fallback } = await supabase
    .from("cities")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (!fallback?.id) {
    const { data: emergency } = await supabase
      .from("cities")
      .insert({
        name: "Mumbai",
        state: "Maharashtra",
        slug: `mumbai-${Date.now().toString(36)}`,
      })
      .select("id")
      .maybeSingle();
    if (emergency?.id) return emergency.id;
  }

  return fallback?.id;
}
