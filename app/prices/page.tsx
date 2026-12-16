import { cookies } from "next/headers";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchServiceCatalog } from "@/lib/serviceCatalog";
import { PriceGuideClient } from "./PriceGuideClient";

export const dynamic = "force-dynamic";

export default async function PriceGuidePage({
  searchParams,
}: {
  searchParams?: { view?: string };
}) {
  const supabase = createSupabaseServerClient();
  let isProviderView = searchParams?.view === "provider";

  if (!isProviderView) {
    const token = cookies().get("zerocut_access")?.value;
    if (token) {
      try {
        const { data: auth } = await supabase.auth.getUser(token);
        if (auth.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", auth.user.id)
            .maybeSingle();
          if (profile?.role === "provider") isProviderView = true;
        }
      } catch {
        // Ignore auth check errors on public price guide.
      }
    }
  }

  const [{ items, error }, { data: categories }] = await Promise.all([
    fetchServiceCatalog(supabase),
    supabase.from("categories").select("id, name, slug").order("name"),
  ]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Badge>Transparent price guide</Badge>
      <h1 className="mt-4 text-3xl font-black sm:text-4xl">
        Common home service prices
      </h1>
      <p className="mt-2 max-w-2xl text-ink/65">
        Upfront typical costs across Indian cities before you book. Final price
        is confirmed by the provider after inspection.
      </p>

      {error ? (
        <Card className="mt-8 p-6 text-sm text-red-700">
          Price guide unavailable: {error.message}
        </Card>
      ) : (
        <PriceGuideClient
          items={items}
          categories={categories || []}
          isProviderView={isProviderView}
        />
      )}
    </main>
  );
}
