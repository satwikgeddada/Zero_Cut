import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["customer", "provider"]),
  fullName: z.string().trim().min(2),
  phone: z.string().trim().optional(),
});

function isAlreadyRegisteredError(error: {
  message?: string;
  code?: string;
  status?: number;
} | null) {
  if (!error) return false;
  const code = (error.code || "").toLowerCase();
  const msg = (error.message || "").toLowerCase();
  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    msg.includes("already been registered") ||
    msg.includes("already registered") ||
    msg.includes("already exists")
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = signupSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    const { data: createdData, error: createError } =
      await supabase.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
        user_metadata: {
          role: body.role,
          full_name: body.fullName,
          phone: body.phone || null,
        },
      });

    if (createError || !createdData.user) {
      if (isAlreadyRegisteredError(createError)) {
        const dupStatus =
          typeof createError?.status === "number" && createError.status >= 400
            ? createError.status
            : 409;
        return NextResponse.json(
          {
            error: "This email is already registered, please log in",
            details: createError?.message || null,
            code: createError?.code || "email_exists",
          },
          { status: dupStatus }
        );
      }

      const status =
        typeof createError?.status === "number" && createError.status >= 400
          ? createError.status
          : 400;
      return NextResponse.json(
        {
          error: createError?.message || "Could not create account",
          details: createError?.message || null,
          code: createError?.code || null,
        },
        { status }
      );
    }

    const userId = createdData.user.id;

    const { error: profileError, status: profileStatus } = await supabase
      .from("profiles")
      .upsert({
        id: userId,
        role: body.role,
        full_name: body.fullName,
        phone: body.phone || null,
        city_id: null,
      });

    if (profileError) {
      await supabase.auth.admin.deleteUser(userId);
      return NextResponse.json(
        {
          error: profileError.message,
          details: profileError.details || profileError.hint || null,
          code: profileError.code || null,
        },
        { status: profileStatus >= 400 ? profileStatus : 500 }
      );
    }

    let destination =
      body.role === "provider" ? "/provider/onboarding" : "/customer/new";

    if (body.role === "provider") {
      const {
        data: provider,
        error: providerError,
        status: providerStatus,
      } = await supabase
        .from("providers")
        .insert({
          user_id: userId,
          name: body.fullName,
          phone: body.phone || null,
          skills: [],
          available: false,
          subscription_status: "active",
        })
        .select("id")
        .maybeSingle();

      if (providerError) {
        await supabase.auth.admin.deleteUser(userId);
        return NextResponse.json(
          {
            error: providerError.message,
            details: providerError.details || providerError.hint || null,
            code: providerError.code || null,
          },
          { status: providerStatus >= 400 ? providerStatus : 500 }
        );
      }

      if (provider) {
        const { error: subscriptionError, status: subscriptionStatus } =
          await supabase.from("subscriptions").upsert(
            {
              provider_id: provider.id,
              plan: "monthly",
              status: "trialing",
              trial_ends_at: new Date(
                Date.now() + 30 * 24 * 60 * 60 * 1000
              ).toISOString(),
              current_period_end: null,
              amount: 2000,
            },
            { onConflict: "provider_id" }
          );

        if (subscriptionError) {
          await supabase.from("providers").delete().eq("id", provider.id);
          await supabase.auth.admin.deleteUser(userId);
          return NextResponse.json(
            {
              error: subscriptionError.message,
              details:
                subscriptionError.details || subscriptionError.hint || null,
              code: subscriptionError.code || null,
            },
            { status: subscriptionStatus >= 400 ? subscriptionStatus : 500 }
          );
        }
      }
    }

    const { data: signInData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: body.email,
        password: body.password,
      });

    if (signInError || !signInData.session) {
      const signInStatus =
        typeof signInError?.status === "number" && signInError.status >= 400
          ? signInError.status
          : 400;
      return NextResponse.json(
        {
          error: signInError?.message || "Could not sign in after signup",
          details: signInError?.message || null,
          code: signInError?.code || null,
        },
        { status: signInStatus }
      );
    }

    const response = NextResponse.json({
      userId,
      role: body.role,
      sessionReady: true,
    });

    response.cookies.set("zerocut_access", signInData.session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: signInData.session.expires_in,
    });
    response.cookies.set("zerocut_refresh", signInData.session.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    response.headers.set("x-zerocut-destination", destination);
    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid signup details", details: error.flatten() },
        { status: 400 }
      );
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }
    const statusValue = (error as { status?: unknown })?.status;
    const status =
      typeof statusValue === "number" && statusValue >= 400 ? statusValue : 500;
    const message =
      error instanceof Error ? error.message : "Could not create account";
    return NextResponse.json({ error: message }, { status });
  }
}
