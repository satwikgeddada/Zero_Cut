-- Idempotent schema fix for public.jobs and public.job_issues

alter table public.jobs
  add column if not exists customer_user_id uuid references auth.users(id) on delete set null,
  add column if not exists image_url text,
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table public.jobs
  alter column customer_id drop not null,
  alter column customer_user_id drop not null,
  alter column city_id drop not null,
  alter column provider_id drop not null,
  alter column image_url drop not null,
  alter column price_min drop not null,
  alter column price_max drop not null,
  alter column final_amount drop not null,
  alter column completed_at drop not null;

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs
  add constraint jobs_status_check check (
    status in (
      'pending',
      'draft',
      'diagnosed',
      'matched',
      'requested',
      'accepted',
      'on_the_way',
      'in_progress',
      'completed',
      'closed',
      'cancelled',
      'declined'
    )
  );

alter table public.job_issues
  add column if not exists skill text,
  add column if not exists urgency text,
  add column if not exists diy_possible boolean not null default false,
  add column if not exists diy_steps jsonb not null default '[]'::jsonb,
  add column if not exists price_min integer,
  add column if not exists price_max integer,
  add column if not exists labour integer,
  add column if not exists materials integer;
