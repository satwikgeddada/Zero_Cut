# Supabase setup

1. Copy `.env.example` to `.env.local`.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`.
3. Apply migrations in order:
   - `supabase/migrations/20261215000100_initial.sql`
   - `supabase/migrations/20261215000200_job_status.sql`
   - `supabase/migrations/20261215000300_city_coordinates.sql`
   - `supabase/migrations/20261215000400_india_data.sql`
4. Run these seed files in the Supabase SQL editor:
   - `supabase/cities_seed.sql`
   - `supabase/providers_seed.sql`
   - `supabase/seed.sql`

Keep `SUPABASE_SERVICE_KEY` only on the server. Never expose it to browser code.
