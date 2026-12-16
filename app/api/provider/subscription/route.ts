import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get("zerocut_access")?.value;
  if (!accessToken) {
    return NextResponse.json({ error: "Please log in" }, { status: 401 });
  }

  const supabase = createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser(accessToken);
  if (!auth.user) {
    return NextResponse.json({ error: "Session expired" }, { status: 401 });
  }

  const { data: provider } = await supabase
    .from("providers")
    .select("id,name")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (!provider) {
    return NextResponse.json({ error: "Complete provider onboarding" }, { status: 404 });
  }

  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("status,trial_ends_at,current_period_end,amount,plan")
    .eq("provider_id", provider.id)
    .maybeSingle();

  if (!subscription) {
    return NextResponse.json({
      provider,
      subscription: null,
    });
  }

  const today = new Date();
  const trialEnd = subscription.trial_ends_at
    ? new Date(subscription.trial_ends_at)
    : null;
  const periodEnd = subscription.current_period_end
    ? new Date(subscription.current_period_end)
    : null;
  const daysLeft = subscription.status === "trialing" && trialEnd
    ? Math.max(0, Math.ceil((trialEnd.getTime() - today.getTime()) / 86400000))
    : 0;

  return NextResponse.json({
    provider,
    subscription: {
      ...subscription,
      daysLeft,
      expiringSoon:
        subscription.status === "trialing" && daysLeft > 0 && daysLeft <= 5,
    },
  });
}

export async function POST(request: NextRequest) {
  const supabase = createSupabaseServerClient();
  let providerId: string | null = null;

  try {
    const raw = await request.text();
    if (raw) {
      const parsed = JSON.parse(raw) as { providerId?: string };
      if (parsed?.providerId) providerId = parsed.providerId;
    }
  } catch {
    providerId = null;
  }

  if (!providerId) {
    const accessToken = request.cookies.get("zerocut_access")?.value;
    if (!accessToken) {
      return NextResponse.json({ error: "Please log in" }, { status: 401 });
    }

    const { data: auth } = await supabase.auth.getUser(accessToken);
    if (!auth.user) {
      return NextResponse.json({ error: "Session expired" }, { status: 401 });
    }

    const { data: provider } = await supabase
      .from("providers")
      .select("id")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    if (!provider) {
      return NextResponse.json(
        { error: "Complete provider onboarding" },
        { status: 404 }
      );
    }
    providerId = provider.id;
  }

  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setDate(periodEnd.getDate() + 30);

  const { data: subscription, error } = await supabase
    .from("subscriptions")
    .upsert(
      {
        provider_id: providerId,
        plan: "monthly",
        status: "active",
        current_period_end: periodEnd.toISOString(),
        trial_ends_at: null,
        amount: 2000,
        updated_at: now.toISOString(),
      },
      { onConflict: "provider_id" }
    )
    .select("status,current_period_end,amount")
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Could not activate mock plan", details: error.message },
      { status: 500 }
    );
  }

  await supabase
    .from("providers")
    .update({ subscription_status: "active", available: true })
    .eq("id", providerId);

  return NextResponse.json({
    subscription,
    testMode: true,
  });
}
