import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, resolveCity } from "@/lib/supabase/server";

const sendSchema = z.object({
  reminderId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  providerId: z.string().uuid(),
  service: z.string().trim().min(1),
  cityName: z.string().trim().min(1).optional(),
  createJob: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = sendSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();

    let customerId = body.customerId || null;
    let customerUserId: string | null = null;

    if (body.reminderId) {
      const { data: reminder } = await supabase
        .from("maintenance_reminders")
        .select("id, customer_id, customer_user_id, service")
        .eq("id", body.reminderId)
        .maybeSingle();

      if (reminder) {
        customerId = customerId || reminder.customer_id;
        customerUserId = reminder.customer_user_id || null;
        await supabase
          .from("maintenance_reminders")
          .update({ status: "reminded" })
          .eq("id", reminder.id);
      }
    }

    const { data: notification, error: notifError } = await supabase
      .from("notifications")
      .insert({
        user_id: customerUserId,
        customer_id: customerId,
        provider_id: body.providerId,
        title: `${body.service} reminder`,
        message: `Your scheduled ${body.service} service is due. Tap Book again to confirm a slot.`,
        type: "reminder",
      })
      .select("id, title, message, type, created_at")
      .maybeSingle();

    if (notifError) {
      console.error("[reminders/send] notifications.insert failed:", {
        message: notifError.message,
        code: notifError.code,
        details: notifError.details,
        hint: notifError.hint,
      });
    }

    if (body.createJob && customerId) {
      const { data: customer } = await supabase
        .from("customers")
        .select("id,city_id")
        .eq("id", customerId)
        .maybeSingle();

      let cityId = customer?.city_id || null;
      if (!cityId && body.cityName) {
        cityId = await resolveCity(supabase, body.cityName);
      }

      const { data: job, error } = await supabase
        .from("jobs")
        .insert({
          customer_id: customerId,
          customer_user_id: customerUserId,
          city_id: cityId,
          description: `${body.service} repeat booking`,
          status: "requested",
          provider_id: body.providerId,
          price_min: null,
          price_max: null,
        })
        .select("id,status,provider_id,customer_id,description")
        .maybeSingle();

      if (error) {
        return NextResponse.json(
          {
            error: "Could not create reminder booking",
            details: error.message,
          },
          { status: 500 }
        );
      }
      return NextResponse.json({
        notified: true,
        notification,
        job,
        prefilled: true,
      });
    }

    return NextResponse.json({
      notified: true,
      notification,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid reminder request", details: error.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not send reminder" },
      { status: 500 }
    );
  }
}
