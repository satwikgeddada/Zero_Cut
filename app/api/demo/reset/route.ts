import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureDemoSeed } from "@/lib/demoSeed";
import { ensureServiceCatalogSeed } from "@/lib/serviceCatalog";
import { DEMO_ACCOUNTS } from "@/lib/demoAccounts";
import { writeAgentEvent } from "@/lib/agentEvents";
import { recalculateProviderTrust } from "@/lib/trustRecalc";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const resetSchema = z.object({
  scenario: z.boolean().optional(),
  key: z.string().optional(),
});

async function ensureDemoAuthUser(
  supabase: ReturnType<typeof createSupabaseServerClient>,
  account: {
    email: string;
    password: string;
    fullName: string;
    role: "customer" | "provider";
  }
) {
  const { data: listed } = await supabase.auth.admin.listUsers({
    perPage: 200,
  });
  const existing = listed?.users?.find(
    (u) => u.email?.toLowerCase() === account.email.toLowerCase()
  );

  let userId: string | null = existing?.id || null;
  if (userId) {
    await supabase.auth.admin.updateUserById(userId, {
      password: account.password,
      email_confirm: true,
      user_metadata: {
        role: account.role,
        full_name: account.fullName,
      },
    });
  } else {
    const { data: created } = await supabase.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: {
        role: account.role,
        full_name: account.fullName,
      },
    });
    userId = created?.user?.id || null;
  }

  if (userId) {
    await supabase.from("profiles").upsert({
      id: userId,
      role: account.role,
      full_name: account.fullName,
      phone: "+91 98765 43210",
    });
  }

  return userId;
}

export async function POST(request: NextRequest) {
  try {
    const body = resetSchema.parse(await request.json());
    const expectedKey = process.env.DEMO_ADMIN_KEY;
    const suppliedKey =
      request.headers.get("x-demo-key") ||
      request.nextUrl.searchParams.get("key") ||
      body.key;

    if (expectedKey && suppliedKey !== expectedKey) {
      return NextResponse.json(
        { error: "Invalid or missing demo admin key" },
        { status: 401 }
      );
    }

    const supabase = createSupabaseServerClient();

    const { error: schemaError } = await supabase
      .from("providers")
      .select("id, bio, experience_years, photo_url")
      .limit(1);
    const { error: jobColError } = await supabase
      .from("jobs")
      .select("id, lat, lng, short_id")
      .limit(1);
    const { error: catalogError } = await supabase
      .from("service_catalog")
      .select("id")
      .limit(1);

    const firstMissing = schemaError || jobColError || catalogError;
    if (firstMissing) {
      return NextResponse.json(
        {
          error:
            "Supabase schema is missing upgrade tables/columns. Run supabase/migrations/20261216000700_zerocut_full_upgrade.sql in the Supabase SQL Editor, followed by: notify pgrst, 'reload schema';",
          details: firstMissing.message,
        },
        { status: 500 }
      );
    }

    const emptyUuid = "00000000-0000-0000-0000-000000000000";
    await supabase.from("notifications").delete().neq("id", emptyUuid);
    await supabase.from("provider_ratings").delete().neq("id", emptyUuid);
    await supabase.from("agent_events").delete().neq("id", emptyUuid);
    await supabase.from("job_requests").delete().neq("id", emptyUuid);
    await supabase.from("maintenance_reminders").delete().neq("id", emptyUuid);
    await supabase.from("followups").delete().neq("id", emptyUuid);
    await supabase.from("job_issues").delete().neq("id", emptyUuid);
    await supabase.from("jobs").delete().neq("id", emptyUuid);
    await supabase.from("provider_skills").delete().neq("id", emptyUuid);
    await supabase.from("subscriptions").delete().neq("id", emptyUuid);
    await supabase.from("customers").delete().neq("id", emptyUuid);
    await supabase.from("providers").delete().neq("id", emptyUuid);

    await ensureDemoSeed(supabase);
    await ensureServiceCatalogSeed(supabase);

    const [demoCustomerUserId, demoProviderUserId] = await Promise.all([
      ensureDemoAuthUser(supabase, DEMO_ACCOUNTS.customer),
      ensureDemoAuthUser(supabase, DEMO_ACCOUNTS.provider),
    ]);

    const { data: customer } = await supabase
      .from("customers")
      .select("id")
      .limit(1)
      .maybeSingle();

    const { data: bengaluru } = await supabase
      .from("cities")
      .select("id, lat, lng")
      .ilike("name", "Bengaluru")
      .limit(1)
      .maybeSingle();

    // Ensure 3 distinct Trust tiers (Gold >= 85, Silver 70-84, New < 70)
    const { data: goldProv } = await supabase
      .from("providers")
      .select("id")
      .eq("name", "Ramesh Plumbing Works")
      .maybeSingle();
    const { data: silverProv } = await supabase
      .from("providers")
      .select("id")
      .eq("name", "Krishna LeakFix")
      .maybeSingle();

    let newTierProvId: string | null = null;
    if (bengaluru?.id) {
      const { data: newProv } = await supabase
        .from("providers")
        .upsert(
          {
            name: "NewGen Home Care",
            city_id: bengaluru.id,
            skills: ["plumbing", "cleaning"],
            phone: "+91 90000 00777",
            lat: 12.96,
            lng: 77.59,
            rating: 3.1,
            avg_response_mins: 78,
            repeat_customer_pct: 20,
            trust_score: 52,
            available: true,
            subscription_status: "active",
            service_radius_km: 15,
            price_per_visit: 450,
            flagged: false,
          },
          { onConflict: "name" }
        )
        .select("id")
        .maybeSingle();
      newTierProvId = newProv?.id || null;
    }

    if (goldProv?.id) {
      await supabase
        .from("providers")
        .update({
          avg_response_mins: 12,
          repeat_customer_pct: 85,
          flagged: false,
          flag_reason: null,
        })
        .eq("id", goldProv.id);
    }
    if (silverProv?.id) {
      await supabase
        .from("providers")
        .update({
          avg_response_mins: 36,
          repeat_customer_pct: 55,
          flagged: false,
          flag_reason: null,
        })
        .eq("id", silverProv.id);
    }

    if (newTierProvId) {
      const { data: catRows } = await supabase
        .from("categories")
        .select("id, slug")
        .in("slug", ["plumbing", "cleaning"]);
      for (const cat of catRows || []) {
        await supabase
          .from("provider_skills")
          .upsert(
            { provider_id: newTierProvId, category_id: cat.id, price_per_visit: 450 },
            { onConflict: "provider_id,category_id" }
          );
      }
      await supabase.from("subscriptions").upsert(
        {
          provider_id: newTierProvId,
          plan: "monthly",
          status: "active",
          trial_ends_at: null,
          current_period_end: new Date(Date.now() + 30 * 86400000).toISOString(),
          amount: 2000,
        },
        { onConflict: "provider_id" }
      );
    }

    // Seed 10+ ratings for the 3 Trust-tier demo providers + 5 regional showcase providers + Varun MultiFix
    const { data: regionalRows } = await supabase
      .from("providers")
      .select("id, name, trust_score")
      .in("name", [
        "Konaseema Fixers",
        "Godavari CoolTech",
        "Amalapuram Home Care",
        "Andheri MultiFix Pro",
        "Dadar NewGen Helpers",
        "Varun MultiFix",
      ]);

    const ratingSeedPlan: Array<{
      providerId: string | null | undefined;
      ratings: number[];
      comments: string[];
    }> = [
      {
        providerId: goldProv?.id,
        ratings: [5, 5, 5, 5, 5, 4, 5, 5, 5, 5, 4, 5],
        comments: ["On-time and clean work", "Zero extra charges", "Very thorough"],
      },
      {
        providerId: silverProv?.id,
        ratings: [4, 4, 5, 4, 4, 3, 4, 4, 5, 4, 4],
        comments: ["Good repair, arrived 15 min late", "Fair pricing", "Fixed the pipe joint"],
      },
      {
        providerId: newTierProvId,
        ratings: [3, 4, 3, 2, 3, 4, 3, 3, 2, 3],
        comments: ["Needed follow-up visit", "Polite technician", "Took longer than expected"],
      },
    ];

    const extraRatedProviderIds: string[] = [];
    for (const rp of regionalRows || []) {
      extraRatedProviderIds.push(rp.id);
      if (Number(rp.trust_score) >= 85) {
        ratingSeedPlan.push({
          providerId: rp.id,
          ratings: [5, 5, 5, 4, 5, 5, 5, 4, 5, 5, 5],
          comments: [
            "Punctual arrival, clean work, exact estimate.",
            "Transparent pricing and zero extra fee.",
            "Fixed everything in a single visit.",
          ],
        });
      } else if (Number(rp.trust_score) >= 70) {
        ratingSeedPlan.push({
          providerId: rp.id,
          ratings: [4, 4, 5, 4, 3, 4, 4, 5, 4, 4],
          comments: [
            "Good service and fair pricing.",
            "Polite and helpful technician.",
            "Resolved the issue neatly.",
          ],
        });
      } else {
        ratingSeedPlan.push({
          providerId: rp.id,
          ratings: [3, 4, 3, 3, 4, 3, 3, 4, 3, 3],
          comments: [
            "Completed the repair; response took a bit longer.",
            "Reasonable rate for basic work.",
            "Arrived after initial delay.",
          ],
        });
      }
    }

    for (const plan of ratingSeedPlan) {
      if (!plan.providerId) continue;
      await supabase.from("provider_ratings").insert(
        plan.ratings.map((score, idx) => ({
          provider_id: plan.providerId,
          customer_name: `Homeowner ${idx + 1}`,
          rating: score,
          comment: plan.comments[idx % plan.comments.length],
        }))
      );
    }

    // Link demo provider account (Varun MultiFix) + 8 sample requests/jobs + 6 months earnings history
    const { data: demoProviderRow } = await supabase
      .from("providers")
      .select("id")
      .eq("name", "Varun MultiFix")
      .maybeSingle();

    if (demoProviderRow?.id) {
      if (demoProviderUserId) {
        await supabase
          .from("providers")
          .update({
            user_id: demoProviderUserId,
            bio: "ZeroCut verified plumbing & electrical specialist in Whitefield & Indiranagar with 8 years of experience.",
            experience_years: 8,
            photo_url: "https://api.dicebear.com/8.x/initials/svg?seed=VM",
            avg_response_mins: 14,
            repeat_customer_pct: 78,
            service_radius_km: 25,
            price_per_visit: 500,
            available: true,
            subscription_status: "active",
          })
          .eq("id", demoProviderRow.id);
      }
      await supabase.from("subscriptions").upsert(
        {
          provider_id: demoProviderRow.id,
          plan: "monthly",
          status: "active",
          trial_ends_at: null,
          current_period_end: new Date(
            Date.now() + 30 * 86400000
          ).toISOString(),
          amount: 2000,
        },
        { onConflict: "provider_id" }
      );

      if (customer?.id && bengaluru?.id) {
        // 6 months of completed jobs for earnings chart
        for (let month = 0; month < 6; month += 1) {
          const d = new Date();
          d.setMonth(d.getMonth() - month);
          await supabase.from("jobs").insert({
            customer_id: customer.id,
            customer_user_id: demoCustomerUserId,
            city_id: bengaluru.id,
            description: `Completed plumbing & electrical checkup (Month -${month})`,
            status: "completed",
            provider_id: demoProviderRow.id,
            price_min: 700,
            price_max: 1200,
            final_amount: 950 + month * 100,
            lat: bengaluru.lat ?? 12.9716,
            lng: bengaluru.lng ?? 77.5946,
            created_at: d.toISOString(),
            completed_at: d.toISOString(),
          });
        }

        // 8 sample requests/jobs in different statuses (requested, accepted, in_progress, completed)
        const sampleDemoJobs = [
          {
            desc: "Kitchen sink tap dripping continuously",
            status: "requested",
            reqStatus: "pending",
            skill: "plumbing",
            problem: "Leaking tap",
            min: 300,
            max: 600,
            finalAmount: null,
            area: "Indiranagar, Bengaluru",
          },
          {
            desc: "Bedroom ceiling fan regulator sparking & humming",
            status: "requested",
            reqStatus: "pending",
            skill: "electrical",
            problem: "Ceiling fan repair",
            min: 300,
            max: 700,
            finalAmount: null,
            area: "Whitefield, Bengaluru",
          },
          {
            desc: "Bathroom flush tank valve replacement",
            status: "accepted",
            reqStatus: "accepted",
            skill: "plumbing",
            problem: "Toilet flush tank repair",
            min: 400,
            max: 900,
            finalAmount: null,
            area: "HSR Layout, Bengaluru",
          },
          {
            desc: "Main distribution box MCB tripping under AC load",
            status: "accepted",
            reqStatus: "accepted",
            skill: "electrical",
            problem: "Tripped MCB",
            min: 200,
            max: 450,
            finalAmount: null,
            area: "Koramangala, Bengaluru",
          },
          {
            desc: "Living room switchboard socket burning smell",
            status: "in_progress",
            reqStatus: "accepted",
            skill: "electrical",
            problem: "Switchboard repair",
            min: 300,
            max: 600,
            finalAmount: null,
            area: "Marathahalli, Bengaluru",
          },
          {
            desc: "Clogged utility balcony drain cleared",
            status: "completed",
            reqStatus: "accepted",
            skill: "plumbing",
            problem: "Clogged drain",
            min: 400,
            max: 900,
            finalAmount: 650,
            area: "Domlur, Bengaluru",
          },
          {
            desc: "Jet spray and angle cock replacement",
            status: "completed",
            reqStatus: "accepted",
            skill: "plumbing",
            problem: "Jet spray replacement",
            min: 300,
            max: 650,
            finalAmount: 500,
            area: "Ulsoor, Bengaluru",
          },
          {
            desc: "Tube light LED batten & modular switch fitment",
            status: "completed",
            reqStatus: "accepted",
            skill: "electrical",
            problem: "LED panel replacement",
            min: 250,
            max: 550,
            finalAmount: 450,
            area: "CV Raman Nagar, Bengaluru",
          },
        ];

        for (const item of sampleDemoJobs) {
          const isCompleted = item.status === "completed";
          const { data: sJob } = await supabase
            .from("jobs")
            .insert({
              customer_id: customer.id,
              customer_user_id: demoCustomerUserId,
              city_id: bengaluru.id,
              description: item.desc,
              status: item.status,
              provider_id: demoProviderRow.id,
              price_min: item.min,
              price_max: item.max,
              final_amount: item.finalAmount,
              lat: bengaluru.lat ?? 12.9716,
              lng: bengaluru.lng ?? 77.5946,
              booked_slot: "Tomorrow, 10:00 AM - 12:00 PM",
              booked_address: item.area,
              completed_at: isCompleted
                ? new Date(Date.now() - 2 * 86400000).toISOString()
                : null,
            })
            .select("id")
            .maybeSingle();

          if (sJob?.id) {
            await supabase.from("job_issues").insert({
              job_id: sJob.id,
              problem: item.problem,
              skill: item.skill,
              urgency: "medium",
              diy_possible: false,
              diy_steps: [],
              price_min: item.min,
              price_max: item.max,
              labour: Math.round((item.min + item.max) * 0.4),
              materials: Math.round((item.min + item.max) * 0.2),
            });
            await supabase.from("job_requests").insert({
              job_id: sJob.id,
              provider_id: demoProviderRow.id,
              status: item.reqStatus,
            });
            await writeAgentEvent(
              supabase,
              sJob.id,
              "matching",
              `Matching agent: routed ${item.problem} (${item.area}) to Varun MultiFix`,
              "done"
            );
          }
        }
      }
    }

    // Feature 4 demo data: 6 completed jobs with followups (4 resolved "yes", 2 unresolved "no", 1 flagged provider)
    const followupSeedDefs = [
      { providerId: goldProv?.id, response: "yes", resolved: true, comment: "Tap leak fixed cleanly", desc: "Kitchen tap repair" },
      { providerId: goldProv?.id, response: "yes", resolved: true, comment: "No drips since last week", desc: "Bathroom valve fix" },
      { providerId: silverProv?.id, response: "yes", resolved: true, comment: "Drain flows fast now", desc: "Clogged sink drain" },
      { providerId: silverProv?.id, response: "yes", resolved: true, comment: "Works well", desc: "Washbasin pipe replacement" },
      { providerId: newTierProvId, response: "no", resolved: false, comment: "Tap started dripping again", desc: "Tap washer replacement" },
      { providerId: newTierProvId, response: "no", resolved: false, comment: "Still leaking under sink", desc: "Sink joint seal" },
    ];

    if (customer?.id && bengaluru?.id) {
      for (const item of followupSeedDefs) {
        if (!item.providerId) continue;
        const completedAt = new Date(Date.now() - 8 * 86400000).toISOString();
        const { data: fJob } = await supabase
          .from("jobs")
          .insert({
            customer_id: customer.id,
            customer_user_id: demoCustomerUserId,
            city_id: bengaluru.id,
            description: item.desc,
            status: "completed",
            provider_id: item.providerId,
            price_min: 500,
            price_max: 1000,
            final_amount: 750,
            completed_at: completedAt,
          })
          .select("id")
          .maybeSingle();

        if (fJob?.id) {
          await supabase.from("followups").insert({
            job_id: fJob.id,
            due_at: new Date(Date.now() - 86400000).toISOString(),
            response: item.response,
            comment: item.comment,
            resolved: item.resolved,
          });
          await writeAgentEvent(
            supabase,
            fJob.id,
            "followup",
            item.response === "yes"
              ? `Follow-up agent: customer confirmed issue is fixed ("${item.comment}")`
              : `Follow-up agent: issue not resolved, provider flagged ("${item.comment}")`,
            "done"
          );
        }
      }
    }

    // Recalculate trust scores for all showcase & demo tier providers based on ratings + followups
    const trustRecalcIds = Array.from(
      new Set(
        [
          goldProv?.id,
          silverProv?.id,
          newTierProvId,
          ...extraRatedProviderIds,
        ].filter(Boolean) as string[]
      )
    );
    for (const pid of trustRecalcIds) {
      await recalculateProviderTrust(supabase, pid);
    }

    // Feature 3 demo data: 4 maintenance reminders (1 overdue, 1 due this week, 2 later)
    if (customer?.id) {
      const reminderDefs = [
        {
          service: "Pest control",
          daysOffset: -5,
          providerId: goldProv?.id || demoProviderRow?.id || null,
        },
        {
          service: "AC service",
          daysOffset: 3,
          providerId: demoProviderRow?.id || goldProv?.id || null,
        },
        {
          service: "Deep cleaning",
          daysOffset: 45,
          providerId: silverProv?.id || demoProviderRow?.id || null,
        },
        {
          service: "Water purifier",
          daysOffset: 90,
          providerId: goldProv?.id || demoProviderRow?.id || null,
        },
      ];
      for (const rem of reminderDefs) {
        if (!rem.providerId) continue;
        await supabase.from("maintenance_reminders").insert({
          customer_id: customer.id,
          customer_user_id: demoCustomerUserId,
          provider_id: rem.providerId,
          service: rem.service,
          next_due: new Date(
            Date.now() + rem.daysOffset * 86400000
          ).toISOString(),
          status: "scheduled",
        });
      }
    }

    let scenarioJobId: string | null = null;
    if (body.scenario) {
      const { data: job, error: scenarioError } = await supabase
        .from("jobs")
        .insert({
          customer_id: customer?.id || null,
          customer_user_id: demoCustomerUserId,
          city_id: bengaluru?.id,
          description: "Leaking tap and faulty ceiling fan",
          status: "diagnosed",
          provider_id: null,
          lat: bengaluru?.lat ?? 12.9716,
          lng: bengaluru?.lng ?? 77.5946,
          price_min: 1100,
          price_max: 2200,
        })
        .select("id")
        .single();

      if (scenarioError || !job) {
        return NextResponse.json(
          {
            error: "Could not create demo scenario job",
            details: scenarioError?.message || null,
          },
          { status: 500 }
        );
      }

      scenarioJobId = job.id;
      await supabase.from("job_issues").insert([
        {
          job_id: job.id,
          problem: "Leaking tap",
          skill: "plumbing",
          urgency: "medium",
          diy_possible: true,
          diy_steps: ["Close the water valve", "Inspect the washer"],
          price_min: 500,
          price_max: 1000,
          labour: 500,
          materials: 300,
        },
        {
          job_id: job.id,
          problem: "Fan not working",
          skill: "electrical",
          urgency: "high",
          diy_possible: false,
          diy_steps: [],
          price_min: 600,
          price_max: 1200,
          labour: 700,
          materials: 300,
        },
      ]);

      await writeAgentEvent(
        supabase,
        job.id,
        "diagnosis",
        "Diagnosis agent: found 2 issues (Leaking tap, Fan not working)",
        "done"
      );
      await writeAgentEvent(
        supabase,
        job.id,
        "pricing",
        "Pricing agent: ₹1,100–₹2,200 estimated",
        "done"
      );
    }

    return NextResponse.json({
      reset: true,
      scenarioJobId,
      seeded: {
        tierProviders: [goldProv?.id, silverProv?.id, newTierProvId].filter(Boolean),
        reminders: 4,
        followupJobs: 6,
      },
      demoAccounts: {
        customer: {
          email: DEMO_ACCOUNTS.customer.email,
          password: DEMO_ACCOUNTS.customer.password,
        },
        provider: {
          email: DEMO_ACCOUNTS.provider.email,
          password: DEMO_ACCOUNTS.provider.password,
        },
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid reset request" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        error: "Could not reset demo data",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
