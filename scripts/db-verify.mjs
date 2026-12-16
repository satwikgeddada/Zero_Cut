import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const { Client } = pg;

function loadEnvLocal() {
  const values = {};
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return values;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    values[key] = val;
  }
  return values;
}

const REQUIRED_TABLES = [
  "service_catalog",
  "provider_skills",
  "job_requests",
  "provider_ratings",
  "agent_events",
];

const REQUIRED_PROVIDER_COLUMNS = [
  "bio",
  "experience_years",
  "photo_url",
];

const envLocal = loadEnvLocal();
const databaseUrl = envLocal.DATABASE_URL || process.env.DATABASE_URL;
const supabaseUrl = envLocal.SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseServiceKey =
  envLocal.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_KEY;

let hasMissing = false;

if (databaseUrl) {
  const isLocal =
    databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");
  const client = new Client({
    connectionString: databaseUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    await client.connect();

    const { rows: tableRows } = await client.query(
      `select table_name from information_schema.tables where table_schema = 'public' and table_name = any($1)`,
      [REQUIRED_TABLES]
    );
    const existingTables = new Set(tableRows.map((r) => r.table_name));
    for (const table of REQUIRED_TABLES) {
      const ok = existingTables.has(table);
      if (!ok) hasMissing = true;
      console.log(`${ok ? "OK     " : "MISSING"} | table public.${table}`);
    }

    const { rows: colRows } = await client.query(
      `select column_name from information_schema.columns where table_schema = 'public' and table_name = 'providers' and column_name = any($1)`,
      [REQUIRED_PROVIDER_COLUMNS]
    );
    const existingCols = new Set(colRows.map((r) => r.column_name));
    for (const col of REQUIRED_PROVIDER_COLUMNS) {
      const ok = existingCols.has(col);
      if (!ok) hasMissing = true;
      console.log(`${ok ? "OK     " : "MISSING"} | column providers.${col}`);
    }

    const { rows: provCountRows } = await client.query(
      "select count(*)::int as cnt from public.providers"
    );
    const provCount = provCountRows[0]?.cnt ?? 0;
    console.log(`COUNT   | providers = ${provCount}`);

    if (existingTables.has("service_catalog")) {
      const { rows: catCountRows } = await client.query(
        "select count(*)::int as cnt from public.service_catalog"
      );
      const catCount = catCountRows[0]?.cnt ?? 0;
      const catOk = catCount >= 60;
      if (!catOk) hasMissing = true;
      console.log(
        `${catOk ? "OK     " : "MISSING"} | count service_catalog = ${catCount} (expected 60+)`
      );
    } else {
      console.log("MISSING | count service_catalog = 0 (table missing, expected 60+)");
      hasMissing = true;
    }
  } catch (err) {
    console.error(`CONNECTION_ERROR | ${err?.message || String(err)}`);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
} else if (supabaseUrl && supabaseServiceKey) {
  console.log(
    "NOTE    | DATABASE_URL missing in .env.local; verifying via Supabase REST API instead"
  );
  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const tableExistsMap = {};
  for (const table of REQUIRED_TABLES) {
    const { error } = await admin.from(table).select("id").limit(1);
    const ok = !error;
    tableExistsMap[table] = ok;
    if (!ok) hasMissing = true;
    console.log(
      `${ok ? "OK     " : "MISSING"} | table public.${table}${error ? ` (${error.message})` : ""}`
    );
  }

  for (const col of REQUIRED_PROVIDER_COLUMNS) {
    const { error } = await admin.from("providers").select(col).limit(1);
    const ok = !error;
    if (!ok) hasMissing = true;
    console.log(
      `${ok ? "OK     " : "MISSING"} | column providers.${col}${error ? ` (${error.message})` : ""}`
    );
  }

  const { count: provCount, error: provErr } = await admin
    .from("providers")
    .select("id", { count: "exact", head: true });
  console.log(
    `COUNT   | providers = ${provErr ? "error" : provCount ?? 0}${provErr ? ` (${provErr.message})` : ""}`
  );

  if (tableExistsMap.service_catalog) {
    const { count: catCount, error: catErr } = await admin
      .from("service_catalog")
      .select("id", { count: "exact", head: true });
    const countVal = catCount ?? 0;
    const ok = !catErr && countVal >= 60;
    if (!ok) hasMissing = true;
    console.log(
      `${ok ? "OK     " : "MISSING"} | count service_catalog = ${countVal} (expected 60+)`
    );
  } else {
    hasMissing = true;
    console.log("MISSING | count service_catalog = 0 (table missing, expected 60+)");
  }
} else {
  console.error("ERROR: DATABASE_URL (and SUPABASE_URL/SUPABASE_SERVICE_KEY) missing in .env.local.");
  process.exit(1);
}

process.exit(hasMissing ? 1 : 0);
