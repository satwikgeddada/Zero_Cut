import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSupabaseServerClient,
  resolveCity,
} from "@/lib/supabase/server";
import { homeRepairSystemPrompt } from "@/lib/ai/prompts";
import { writeAgentEvent } from "@/lib/agentEvents";
import {
  fetchServiceCatalog,
  matchCatalogItemForIssue,
  type ServiceCatalogItem,
} from "@/lib/serviceCatalog";

const diagnosisSchema = z.object({
  issues: z.array(
    z.object({
      problem: z.string().min(1),
      skill: z.enum([
        "plumbing",
        "electrical",
        "ac-repair",
        "cleaning",
        "carpentry",
        "pest-control",
        "painting",
        "appliance-repair",
        "cooking",
        "gardening",
        "general",
      ]),
      urgency: z.enum(["low", "medium", "high"]),
      diy_possible: z.boolean(),
      diy_steps: z.array(z.string()),
      price_min: z.number().int().nonnegative(),
      price_max: z.number().int().nonnegative(),
      labour: z.number().int().nonnegative(),
      materials: z.number().int().nonnegative(),
    })
  ).min(1),
});

const requestSchema = z.object({
  description: z.string().trim().min(3),
  imageBase64: z.string().optional(),
  cityName: z.string().trim().min(1).optional(),
  cityId: z.string().uuid().optional(),
  providerId: z.string().uuid().optional(),
  lat: z.number().finite().optional(),
  lng: z.number().finite().optional(),
}).refine(
  (body) => Boolean(body.cityName || body.cityId),
  { message: "City is required" }
);

function buildMockIssueFromCatalog(
  catalogItem: ServiceCatalogItem,
  urgency: "low" | "medium" | "high" = "medium",
  diySteps: string[] = []
) {
  const labour = Math.round(catalogItem.typical_min * 0.7);
  const materials = Math.max(0, Math.round((catalogItem.typical_min + catalogItem.typical_max) / 2) - labour);
  const validSkills = new Set([
    "plumbing",
    "electrical",
    "ac-repair",
    "cleaning",
    "carpentry",
    "pest-control",
    "painting",
    "appliance-repair",
    "cooking",
    "gardening",
    "general",
  ]);
  const skill = validSkills.has(catalogItem.category_slug)
    ? catalogItem.category_slug
    : "general";

  return {
    problem: catalogItem.problem_name,
    skill: skill as z.infer<typeof diagnosisSchema>["issues"][number]["skill"],
    urgency,
    diy_possible: catalogItem.diy_possible,
    diy_steps: diySteps,
    price_min: catalogItem.typical_min,
    price_max: catalogItem.typical_max,
    labour,
    materials,
  };
}

function mockDiagnosis(description: string, catalog: ServiceCatalogItem[] = []) {
  const text = description.toLowerCase();

  const directCatalogMatch = matchCatalogItemForIssue(catalog, description, "", description);
  const hasMultiple =
    (text.includes("tap") || text.includes("leak") || text.includes("pipe")) &&
    (text.includes("fan") || text.includes("mcb") || text.includes("electrical"));

  if (!hasMultiple && directCatalogMatch && text.includes(directCatalogMatch.problem_name.toLowerCase())) {
    return {
      issues: [
        buildMockIssueFromCatalog(
          directCatalogMatch,
          directCatalogMatch.category_slug === "electrical" ? "high" : "medium",
          directCatalogMatch.diy_possible
            ? ["Turn off the main supply or switch before inspecting", "Call a verified pro if the issue persists"]
            : []
        ),
      ],
    };
  }

  if (
    (text.includes("tap") || text.includes("leak") || text.includes("pipe")) &&
    (text.includes("fan") || text.includes("mcb") || text.includes("electrical"))
  ) {
    const issues = [];
    if (text.includes("tap") || text.includes("leak") || text.includes("pipe")) {
      issues.push({
        problem: "Leaking tap or loose pipe joint",
        skill: "plumbing",
        urgency: "medium",
        diy_possible: true,
        diy_steps: [
          "Close the nearest water valve",
          "Inspect the tap washer and visible joint",
        ],
        price_min: 500,
        price_max: 1000,
        labour: 500,
        materials: 300,
      });
    }
    if (text.includes("fan") || text.includes("mcb") || text.includes("electrical")) {
      issues.push({
        problem: text.includes("mcb")
          ? "Tripped MCB requiring electrical inspection"
          : "Faulty ceiling fan or switch",
        skill: "electrical",
        urgency: "high",
        diy_possible: true,
        diy_steps: text.includes("mcb")
          ? [
              "Keep hands dry and switch off connected appliances",
              "Reset the MCB once from the main distribution box",
              "If it trips again, stop and call an electrician",
            ]
          : [
              "Switch off the fan at the regulator and mains",
              "Check whether the fan has any loose external connection",
              "Do not open the switchboard or motor housing",
            ],
        price_min: text.includes("mcb") ? 400 : 600,
        price_max: text.includes("mcb") ? 900 : 1200,
        labour: text.includes("mcb") ? 500 : 700,
        materials: text.includes("mcb") ? 150 : 300,
      });
    }
    return { issues };
  }

  if (text.includes("mcb") || text.includes("tripped breaker") || text.includes("breaker")) {
    return {
      issues: [{
        problem: "Tripped MCB requiring electrical inspection",
        skill: "electrical",
        urgency: "high",
        diy_possible: true,
        diy_steps: [
          "Keep hands dry and switch off connected appliances",
          "Reset the MCB once from the main distribution box",
          "If it trips again, stop and call an electrician",
        ],
        price_min: 400,
        price_max: 900,
        labour: 500,
        materials: 150,
      }],
    };
  }

  if (text.includes("tap") || text.includes("leak") || text.includes("pipe")) {
    return {
      issues: [{
        problem: "Leaking tap or loose pipe joint",
        skill: "plumbing",
        urgency: "medium",
        diy_possible: true,
        diy_steps: [
          "Close the nearest water valve",
          "Inspect the tap washer and visible joint",
        ],
        price_min: 500,
        price_max: 1000,
        labour: 500,
        materials: 300,
      }],
    };
  }

  if (text.includes("fan") || text.includes("switch") || text.includes("wire")) {
    return {
      issues: [{
        problem: "Electrical switch or fan fault",
        skill: "electrical",
        urgency: "high",
        diy_possible: false,
        diy_steps: [],
        price_min: 600,
        price_max: 1200,
        labour: 700,
        materials: 300,
      }],
    };
  }

  return {
    issues: [{
      problem: "General home repair requiring inspection",
      skill: "general",
      urgency: "medium",
      diy_possible: false,
      diy_steps: [],
      price_min: 700,
      price_max: 1500,
      labour: 900,
      materials: 400,
    }],
  };
}

function parseJsonContent(content: string) {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

async function callVisionLlm(
  description: string,
  imageBase64?: string,
  catalog: ServiceCatalogItem[] = []
) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const catalogReference =
    catalog.length > 0
      ? ` Reference Indian price guide (INR): ${catalog
          .slice(0, 30)
          .map(
            (item) =>
              `${item.problem_name} (${item.category_slug}): ₹${item.typical_min}-₹${item.typical_max}`
          )
          .join("; ")}. Keep estimates realistic and close to these ranges.`
      : "";

  const systemPrompt =
    `${homeRepairSystemPrompt} Diagnose all distinct issues. Consider Indian fixtures and locally available parts.${catalogReference} Return ONLY valid JSON matching this shape: {"issues":[{"problem":"string","skill":"string","urgency":"low|medium|high","diy_possible":true,"diy_steps":["string"],"price_min":number,"price_max":number,"labour":number,"materials":number}]}. Do not include markdown or extra text.`;

  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: `Customer description: ${description}` }];

  if (imageBase64) {
    const imageUrl = imageBase64.startsWith("data:")
      ? imageBase64
      : `data:image/jpeg;base64,${imageBase64}`;
    userContent.push({ type: "image_url", image_url: { url: imageUrl } });
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.OPENAI_VISION_MODEL || "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    throw new Error(`Vision LLM request failed with ${response.status}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("Vision LLM returned no text");
  }

  return diagnosisSchema.parse(parseJsonContent(content));
}

function formatSupabaseError(
  label: string,
  err: {
    message?: string;
    code?: string;
    details?: string | null;
    hint?: string | null;
  } | null
) {
  const payload = {
    message: err?.message || "Unknown database error",
    code: err?.code || null,
    details: err?.details || null,
    hint: err?.hint || null,
  };
  console.error(`[diagnose] ${label}:`, payload);
  return payload;
}

export async function POST(request: NextRequest) {
  const isDev = process.env.NODE_ENV !== "production";
  try {
    const body = requestSchema.parse(await request.json());
    const supabase = createSupabaseServerClient();
    const { items: catalog } = await fetchServiceCatalog(supabase);
    let diagnosis;

    try {
      try {
        diagnosis = await callVisionLlm(body.description, body.imageBase64, catalog);
      } catch {
        diagnosis = await callVisionLlm(body.description, body.imageBase64, catalog);
      }
    } catch {
      diagnosis = mockDiagnosis(body.description, catalog);
    }

    let customerUserId: string | null = null;
    const accessToken = request.cookies.get("zerocut_access")?.value;
    if (accessToken) {
      const { data: auth, error: authError } = await supabase.auth.getUser(accessToken);
      if (authError) {
        console.warn("[diagnose] Failed to resolve customer session:", authError.message);
      }
      customerUserId = auth.user?.id || null;
    }

    const cityId = await resolveCity(supabase, body.cityName, body.cityId);

    let { data: customer } = await supabase
      .from("customers")
      .select("id")
      .eq("city_id", cityId || "")
      .limit(1)
      .maybeSingle();

    if (!customer && cityId) {
      const { data: insertedCustomer, error: customerError } = await supabase
        .from("customers")
        .insert({
          name: "Demo Customer",
          phone: null,
          city_id: cityId,
        })
        .select("id")
        .maybeSingle();
      if (customerError) {
        formatSupabaseError("customers.insert", customerError);
      }
      customer = insertedCustomer;
    }

    const baseJobPayload = {
      city_id: cityId || null,
      customer_id: customer?.id || null,
      customer_user_id: customerUserId,
      description: body.description,
      image_url: body.imageBase64 || null,
      provider_id: null,
      status: "diagnosed",
      price_min: diagnosis.issues.reduce(
        (minimum, issue) => minimum + issue.price_min,
        0
      ),
      price_max: diagnosis.issues.reduce(
        (maximum, issue) => maximum + issue.price_max,
        0
      ),
    };

    let { data: job, error: jobError } = await supabase
      .from("jobs")
      .insert({
        ...baseJobPayload,
        ...(body.lat != null ? { lat: body.lat } : {}),
        ...(body.lng != null ? { lng: body.lng } : {}),
      })
      .select("id")
      .single();

    if (
      jobError &&
      (jobError.code === "PGRST204" || jobError.code === "42703") &&
      (jobError.message?.includes("lat") || jobError.message?.includes("lng"))
    ) {
      console.warn(
        "[diagnose] jobs.lat/lng columns missing in Supabase; retrying insert without coordinates:",
        jobError.message
      );
      const retry = await supabase
        .from("jobs")
        .insert(baseJobPayload)
        .select("id")
        .single();
      job = retry.data;
      jobError = retry.error;
    }

    if (jobError || !job) {
      const logged = formatSupabaseError("jobs.insert", jobError);
      return NextResponse.json(
        {
          error: "Could not save job",
          details: logged.message,
          ...(isDev
            ? {
                code: logged.code,
                hint: logged.hint,
                dbDetails: logged.details,
              }
            : {}),
        },
        { status: 500 }
      );
    }

    const { error: issuesError } = await supabase
      .from("job_issues")
      .insert(
        diagnosis.issues.map((issue) => ({
          job_id: job.id,
          problem: issue.problem,
          skill: issue.skill,
          urgency: issue.urgency,
          diy_possible: issue.diy_possible,
          diy_steps: issue.diy_steps,
          price_min: issue.price_min,
          price_max: issue.price_max,
          labour: issue.labour,
          materials: issue.materials,
        }))
      );

    if (issuesError) {
      const logged = formatSupabaseError("job_issues.insert", issuesError);
      await supabase.from("jobs").delete().eq("id", job.id);
      return NextResponse.json(
        {
          error: "Could not save diagnosis",
          details: logged.message,
          ...(isDev
            ? {
                code: logged.code,
                hint: logged.hint,
                dbDetails: logged.details,
              }
            : {}),
        },
        { status: 500 }
      );
    }

    const totalMin = diagnosis.issues.reduce(
      (minimum, issue) => minimum + issue.price_min,
      0
    );
    const totalMax = diagnosis.issues.reduce(
      (maximum, issue) => maximum + issue.price_max,
      0
    );

    await writeAgentEvent(
      supabase,
      job.id,
      "diagnosis",
      `Diagnosis agent: found ${diagnosis.issues.length} ${diagnosis.issues.length === 1 ? "issue" : "issues"} (${diagnosis.issues.map((i) => i.problem).join(", ")})`,
      "done"
    );

    await writeAgentEvent(
      supabase,
      job.id,
      "pricing",
      `Pricing agent: ₹${totalMin.toLocaleString("en-IN")}–₹${totalMax.toLocaleString("en-IN")} estimated`,
      "done"
    );

    return NextResponse.json({
      jobId: job.id,
      status: "diagnosed",
      preferredProviderId: body.providerId || null,
      issues: diagnosis.issues,
    });
  } catch (error) {
    if (
      error instanceof SyntaxError ||
      (error instanceof Error &&
        error.message.includes("Unexpected") &&
        error.message.includes("JSON"))
    ) {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request", details: error.flatten() },
        { status: 400 }
      );
    }

    console.error("Diagnose route failed:", error);
    return NextResponse.json(
      {
        error: "Diagnosis could not be completed",
        details: error instanceof Error ? error.message : "Unexpected error",
      },
      { status: 500 }
    );
  }
}
