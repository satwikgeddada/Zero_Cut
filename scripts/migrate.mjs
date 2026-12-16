import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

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

function lineNumberFromPosition(sql, position) {
  const posNum = Number(position);
  if (!Number.isFinite(posNum) || posNum <= 0) return null;
  const prefix = sql.slice(0, posNum - 1);
  return prefix.split(/\r?\n/).length;
}

const envLocal = loadEnvLocal();
const databaseUrl = envLocal.DATABASE_URL || process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error("ERROR: DATABASE_URL is missing in .env.local.");
  console.error(
    "Add your Supabase Postgres connection string to .env.local as DATABASE_URL=postgresql://postgres.<ref>:<password>@<host>:5432/postgres"
  );
  console.error(
    "(Supabase Dashboard -> Project Settings -> Database -> Connection string -> URI)"
  );
  process.exit(1);
}

const isLocal =
  databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1");

const client = new Client({
  connectionString: databaseUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

const migrationsDir = path.resolve(process.cwd(), "supabase", "migrations");
const files = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));

try {
  await client.connect();

  await client.query(`
    create table if not exists public.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
  `);

  const { rows: appliedRows } = await client.query(
    "select name from public.schema_migrations"
  );
  const appliedSet = new Set(appliedRows.map((row) => row.name));

  let appliedCount = 0;
  let skippedCount = 0;

  for (const fileName of files) {
    if (appliedSet.has(fileName)) {
      console.log(`SKIP    | ${fileName} (already applied)`);
      skippedCount += 1;
      continue;
    }

    const fullPath = path.join(migrationsDir, fileName);
    const sql = readFileSync(fullPath, "utf8");

    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "insert into public.schema_migrations (name) values ($1) on conflict (name) do nothing",
        [fileName]
      );
      await client.query("COMMIT");
      console.log(`APPLIED | ${fileName}`);
      appliedCount += 1;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      const line = lineNumberFromPosition(sql, err?.position);
      console.error(`ERROR   | File: ${fileName}`);
      console.error(`ERROR   | Message: ${err?.message || String(err)}`);
      console.error(`ERROR   | Line: ${line ?? "unknown"}`);
      if (err?.detail) console.error(`ERROR   | Detail: ${err.detail}`);
      if (err?.hint) console.error(`ERROR   | Hint: ${err.hint}`);
      process.exit(1);
    }
  }

  await client.query("notify pgrst, 'reload schema';");
  console.log(
    `DONE    | applied=${appliedCount} skipped=${skippedCount} total=${files.length} (reloaded PostgREST schema)`
  );
} catch (err) {
  console.error(`CONNECTION_ERROR | ${err?.message || String(err)}`);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
