import { Badge } from "@/components/ui/Badge";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  fetchServiceCatalog,
  type ServiceCatalogItem,
} from "@/lib/serviceCatalog";
import { CustomerRequestForm } from "./CustomerRequestForm";

export const dynamic = "force-dynamic";

export default async function NewCustomerJobPage({
  searchParams,
}: {
  searchParams: { service?: string; problem?: string; providerId?: string };
}) {
  let cities: Array<{ id: string; name: string; lat?: number | null; lng?: number | null }> = [];
  let catalogItems: ServiceCatalogItem[] = [];

  try {
    const supabase = createSupabaseServerClient();
    const [{ data: cityData }, { items }] = await Promise.all([
      supabase.from("cities").select("id, name, lat, lng").order("name"),
      fetchServiceCatalog(supabase),
    ]);
    cities = cityData || [];
    catalogItems = items;
  } catch {
    cities = [];
    catalogItems = [];
  }

  const initialProblemName = searchParams.problem || "";
  const initialDescription = initialProblemName
    ? `${initialProblemName} at my home`
    : searchParams.service
      ? `${searchParams.service} for my home`
      : "";

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <Badge>New service request</Badge>
      <h1 className="mt-4 text-3xl font-black sm:text-4xl">
        What needs fixing?
      </h1>
      <p className="mt-2 text-ink/60">
        Pick a common issue to see typical pricing upfront, locate nearby pros on
        the map, or describe your problem below.
      </p>
      <CustomerRequestForm
        cities={cities}
        catalogItems={catalogItems}
        initialDescription={initialDescription}
        initialProblemName={initialProblemName}
        preferredProviderId={searchParams.providerId}
      />
    </main>
  );
}
