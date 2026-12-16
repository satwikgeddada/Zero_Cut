import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchServiceCatalog } from "@/lib/serviceCatalog";
import {
  CustomerDashboardClient,
  type CustomerJobItem,
  type CustomerReminderItem,
} from "./CustomerDashboardClient";

export const dynamic = "force-dynamic";

export default async function CustomerDashboardPage() {
  const supabase = createSupabaseServerClient();
  const accessToken = cookies().get("zerocut_access")?.value;

  let userId: string | null = null;
  let customerName = "Customer";
  if (accessToken) {
    try {
      const { data: auth } = await supabase.auth.getUser(accessToken);
      userId = auth.user?.id || null;
      if (userId) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", userId)
          .maybeSingle();
        if (profile?.full_name) customerName = profile.full_name;
      }
    } catch {
      userId = null;
    }
  }

  let jobsQuery = supabase
    .from("jobs")
    .select(
      "id, short_id, description, status, price_min, price_max, final_amount, created_at, customer_id, cities(name)"
    )
    .order("created_at", { ascending: false })
    .limit(30);

  if (userId) {
    jobsQuery = jobsQuery.eq("customer_user_id", userId);
  }

  const [{ data: jobsData }, { items: catalogItems }, { data: defaultCity }] =
    await Promise.all([
      jobsQuery,
      fetchServiceCatalog(supabase),
      supabase
        .from("cities")
        .select("lat, lng")
        .not("lat", "is", null)
        .limit(1)
        .maybeSingle(),
    ]);

  const jobs: CustomerJobItem[] = (jobsData || []).map((row) => {
    const cityRel = row.cities as
      | { name: string }[]
      | { name: string }
      | null
      | undefined;
    const city = Array.isArray(cityRel) ? cityRel[0] : cityRel;
    return {
      id: row.id,
      short_id: row.short_id || `ZC-${row.id.slice(0, 4).toUpperCase()}`,
      description: row.description,
      status: row.status,
      price_min: row.price_min,
      price_max: row.price_max,
      final_amount: row.final_amount,
      created_at: row.created_at,
      cityName: city?.name || null,
    };
  });

  const customerIds = Array.from(
    new Set(
      (jobsData || [])
        .map((j) => j.customer_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const { data: remindersData } =
    userId || customerIds.length > 0
      ? await supabase
          .from("maintenance_reminders")
          .select("id, service, next_due, status, provider_id, providers(name)")
          .or(
            [
              userId ? `customer_user_id.eq.${userId}` : "",
              customerIds.length > 0
                ? `customer_id.in.(${customerIds.join(",")})`
                : "",
            ]
              .filter(Boolean)
              .join(",")
          )
          .order("next_due")
      : { data: [] };

  const { data: notificationsData } =
    userId || customerIds.length > 0
      ? await supabase
          .from("notifications")
          .select("id, title, message, type, read, created_at")
          .or(
            [
              userId ? `user_id.eq.${userId}` : "",
              customerIds.length > 0
                ? `customer_id.in.(${customerIds.join(",")})`
                : "",
            ]
              .filter(Boolean)
              .join(",")
          )
          .order("created_at", { ascending: false })
          .limit(10)
      : { data: [] };

  const reminders: CustomerReminderItem[] = (remindersData || []).map((r) => {
    const provRel = r.providers as
      | { name: string }[]
      | { name: string }
      | null
      | undefined;
    const prov = Array.isArray(provRel) ? provRel[0] : provRel;
    return {
      id: r.id,
      service: r.service,
      next_due: r.next_due,
      status: r.status || "scheduled",
      provider_id: r.provider_id,
      providerName: prov?.name || null,
    };
  });

  return (
    <CustomerDashboardClient
      customerName={customerName}
      jobs={jobs}
      reminders={reminders}
      notifications={notificationsData || []}
      catalogItems={catalogItems}
      defaultLat={defaultCity?.lat ?? 12.9716}
      defaultLng={defaultCity?.lng ?? 77.5946}
    />
  );
}
