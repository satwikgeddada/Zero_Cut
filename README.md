# ZeroCut

Zero-commission AI home services marketplace for India. Customers get AI-assisted problem diagnosis, transparent catalog pricing, and live nearby provider discovery on an OpenStreetMap view; service providers pay a flat ₹2,000/month subscription (with their first 30 days free) and keep 100% of every completed job.

## Architecture

- **Frontend & API**: Next.js 14 App Router, TypeScript, Tailwind CSS
- **Maps & Geocoding**: Leaflet + OpenStreetMap (`react-leaflet`, loaded client-side with `ssr: false`) + Nominatim geocoding (`/api/geocode`, 1 req/s rate-limit + cache)
- **Database & Auth**: Supabase Postgres, Row-Level Security (RLS), Email Auth, and Realtime
- **Server-only Agent Pipeline**:
  - Diagnosis & Pricing agents (`/api/agent/diagnose`) anchored to `service_catalog`
  - Matching agent (`/api/agent/match`, `/api/providers/nearby`, decline/timeout auto-reoffer)
  - Scheduling & State Machine (`/api/jobs/[id]/status`)
  - Follow-up & Maintenance agents (`/api/jobs/[id]/status`, `/api/followups/simulate`)

## Environment variables

Set these in `.env.local` (and Vercel Project Settings > Environment Variables):

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Server-side Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Yes | Server-only Supabase service role key |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Browser-safe publishable/anon key for RLS & Realtime |
| `ANTHROPIC_API_KEY` | Optional | Server-only matching explanation copy (fallback built in) |
| `OPENAI_API_KEY` | Optional | Server-only vision diagnosis (catalog-aware fallback built in) |
| `OPENAI_VISION_MODEL` | No | Defaults to `gpt-4o-mini` |
| `DEMO_ADMIN_KEY` | Optional | Protects `/demo?key=...` and `POST /api/demo/reset` when set |

Never prefix secret keys with `NEXT_PUBLIC_`. All AI and service-role keys stay strictly server-side.

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local`:

   ```bash
   copy .env.example .env.local
   ```

3. Apply SQL migrations in the Supabase SQL Editor (after Stage 1, run the consolidated upgrade migration and reload PostgREST schema):

   ```text
   supabase/migrations/20261215000100_initial.sql
   supabase/migrations/20261215000200_job_status.sql
   supabase/migrations/20261215000300_city_coordinates.sql
   supabase/migrations/20261215000400_india_data.sql
   supabase/cities_seed.sql
   supabase/providers_seed.sql
   supabase/seed.sql
   supabase/migrations/20261216000100_auth_stage1.sql
   supabase/migrations/20261216000700_zerocut_full_upgrade.sql
   ```

   Then run:

   ```sql
   notify pgrst, 'reload schema';
   ```

4. Configure Supabase Email Auth:
   - Enable **Email** in Authentication > Providers.
   - For local testing, disable **Confirm email** in Authentication > Providers > Email.
   - Set Site URL to `http://localhost:3000` and add `http://localhost:3000/**` to Redirect URLs.

5. Start the dev server:

   ```bash
   npm run dev
   ```

## Demo accounts & `/demo` reset

Visit `/demo` (or `/demo?key=<DEMO_ADMIN_KEY>` if `DEMO_ADMIN_KEY` is configured) and click **Reset demo data** or **Load scenario**. This restores:

- **Demo Customer**: `demo.customer@zerocut.in` / `DemoPass123!`
- **Demo Provider**: `demo.provider@zerocut.in` / `DemoPass123!` (linked to `Varun MultiFix`, active subscription, 8 sample jobs across `requested`/`accepted`/`in_progress`/`completed`, 6 months of completed job history, 10+ ratings, and upcoming maintenance reminders)
- **Regional showcase**: 12 seeded providers across Amalapuram, Kakinada, Rajahmundry, Hyderabad, and Mumbai with Gold/Silver/New trust tiers, `provider_skills`, and 10+ reviews on 5 showcase providers
- **Preloaded scenario**: `"Leaking tap and faulty ceiling fan"` multi-issue job with `diagnosis` and `pricing` agent events

## Demo script

1. Open `/` to show the ₹2,000 flat fee comparison, "First month free for providers", and 3-step agent pipeline.
2. Open `/prices` to show the 62-item Indian service catalog with search and category filtering (or `/prices?view=provider` for the Suggested quote column).
3. Open `/demo` and click **Load scenario** (or sign in as `demo.customer@zerocut.in` and open `/customer/new`).
4. On `/customer/new`, click a common problem chip to preview typical costs upfront, use geolocation or type a city to locate nearby providers on the map, and submit.
5. Walk through the 6-step job flow (`ZC-XXXX`): Diagnosis → Price estimate (AI vs Price guide side-by-side) → DIY or Pro → Choose provider (map + top 3 + bundle) → Confirm booking (slot, address, notes) → Live tracking + Agent activity timeline.
6. Log in as `demo.provider@zerocut.in` on `/provider` (or switch to the provider view), inspect the notification bell and Requests card, then step the job through **Accept → On the way → Start work → Complete** (entering final amount).
7. Observe live customer tracking updates, updated Earnings chart & Trust score breakdown, and click **Simulate 7 days later** → **No** on the customer job page to trigger a follow-up alert and trust score update.
8. Check `/customer` for active/completed jobs, informational 25% savings, and upcoming maintenance reminders with **Book again**.

## Test suites

```bash
npm run test:production-stage1
npm run test:production-stage2
npm run test:production-stage3
npm run test:production-stage4
npm run test:production-features
npm run test:production-upgrade
```

## Scalability roadmap

See `/roadmap`:
- Horizontal stateless API scaling and queued background jobs for diagnosis, matching, and reminders
- PostGIS spatial indexes for high-density city matching
- Model cost routing across fast vs multimodal models
- WhatsApp, IVR/voice, regional Indian languages (Telugu, Hindi), UPI payouts, and new service verticals
