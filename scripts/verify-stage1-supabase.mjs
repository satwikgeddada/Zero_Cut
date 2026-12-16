import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  const envPath = new URL("../.env.local", import.meta.url);
  const values = {};
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) values[match[1].trim()] = match[2].trim();
  }
  return values;
}

const [mode, value] = process.argv.slice(2);
const env = loadEnv();
const supabase = createClient(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

if (mode === "city") {
  const { data, error } = await supabase
    .from("cities")
    .select("id,name")
    .ilike("name", value)
    .limit(1);
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}

if (mode === "job") {
  const { data, error } = await supabase
    .from("jobs")
    .select("id,city_id,description,status,provider_id,price_min,price_max,final_amount,completed_at")
    .eq("id", value)
    .limit(1);
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}

if (mode === "issues") {
  const { data, error } = await supabase
    .from("job_issues")
    .select("job_id,problem,skill,labour,materials,price_min,price_max")
    .eq("job_id", value);
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}

if (mode === "provider") {
  const { data, error } = await supabase
    .from("providers")
    .select("id,name,rating,avg_response_mins,repeat_customer_pct,trust_score")
    .eq("name", value)
    .limit(1);
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}

if (mode === "followup") {
  const { data, error } = await supabase
    .from("followups")
    .select("id,job_id,due_at,response,resolved")
    .eq("job_id", value)
    .limit(1);
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}

if (mode === "provider-by-id") {
  const { data, error } = await supabase
    .from("providers")
    .select("id,name,rating,avg_response_mins,repeat_customer_pct,trust_score")
    .eq("id", value)
    .limit(1);
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}

if (mode === "reminders") {
  const [providerId, service] = value.split("|");
  let query = supabase
    .from("maintenance_reminders")
    .select("id,customer_id,service,next_due,provider_id")
    .limit(20);
  if (providerId) query = query.eq("provider_id", providerId);
  if (service) query = query.eq("service", service);
  const { data, error } = await query;
  if (error) {
    console.error(JSON.stringify({ error }));
    process.exit(1);
  }
  console.log(JSON.stringify(data || []));
}
