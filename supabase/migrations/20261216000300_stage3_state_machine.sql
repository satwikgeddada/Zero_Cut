-- Stage 3: Full state machine, agent_events, job_requests, short_id, booking fields

-- 1. Extend job status check to include new states
alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs
  add constraint jobs_status_check check (
    status in (
      'pending', 'draft',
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

-- 2. Add booking and tracking columns to jobs
alter table public.jobs
  add column if not exists short_id        text,
  add column if not exists booked_slot     text,
  add column if not exists booked_address  text,
  add column if not exists booked_notes    text,
  add column if not exists declined_providers uuid[] not null default '{}';

-- 3. Sequence for ZC-XXXX short IDs (starts at 1000 so IDs are always 4+ digits)
create sequence if not exists public.job_short_id_seq start 1000 increment 1;

-- 4. Trigger that assigns short_id on insert
create or replace function public.assign_job_short_id()
returns trigger language plpgsql as $$
begin
  if new.short_id is null then
    new.short_id := 'ZC-' || nextval('public.job_short_id_seq')::text;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_assign_short_id on public.jobs;
create trigger jobs_assign_short_id
  before insert on public.jobs
  for each row execute function public.assign_job_short_id();

-- 5. Backfill short_id for existing jobs
do $$
declare
  r record;
begin
  for r in select id from public.jobs where short_id is null order by created_at loop
    update public.jobs
    set short_id = 'ZC-' || nextval('public.job_short_id_seq')::text
    where id = r.id;
  end loop;
end $$;

create unique index if not exists jobs_short_id_unique on public.jobs(short_id);

-- 6. agent_events table
create table if not exists public.agent_events (
  id         uuid        primary key default gen_random_uuid(),
  job_id     uuid        not null references public.jobs(id) on delete cascade,
  agent      text        not null check (agent in ('diagnosis', 'pricing', 'matching', 'scheduling', 'followup')),
  message    text        not null,
  status     text        not null default 'done' check (status in ('running', 'done', 'error')),
  created_at timestamptz not null default now()
);

create index if not exists agent_events_job_id_idx on public.agent_events(job_id);
create index if not exists agent_events_created_at_idx on public.agent_events(created_at);

alter table public.agent_events enable row level security;

drop policy if exists agent_events_public_select on public.agent_events;
create policy agent_events_public_select
  on public.agent_events for select using (true);

drop policy if exists agent_events_service_insert on public.agent_events;
create policy agent_events_service_insert
  on public.agent_events for insert with check (true);

drop policy if exists agent_events_service_delete on public.agent_events;
create policy agent_events_service_delete
  on public.agent_events for delete using (true);

-- 7. job_requests table (tracks which provider is offered a job and their response)
create table if not exists public.job_requests (
  id           uuid        primary key default gen_random_uuid(),
  job_id       uuid        not null references public.jobs(id) on delete cascade,
  provider_id  uuid        not null references public.providers(id) on delete cascade,
  status       text        not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  offered_at   timestamptz not null default now(),
  responded_at timestamptz,
  unique (job_id, provider_id)
);

create index if not exists job_requests_job_id_idx      on public.job_requests(job_id);
create index if not exists job_requests_provider_id_idx on public.job_requests(provider_id);
create index if not exists job_requests_status_idx      on public.job_requests(status);

alter table public.job_requests enable row level security;

drop policy if exists job_requests_public_select on public.job_requests;
create policy job_requests_public_select
  on public.job_requests for select using (true);

drop policy if exists job_requests_service_insert on public.job_requests;
create policy job_requests_service_insert
  on public.job_requests for insert with check (true);

drop policy if exists job_requests_service_update on public.job_requests;
create policy job_requests_service_update
  on public.job_requests for update using (true) with check (true);

-- 8. Allow customer read on followups & maintenance_reminders and realtime publication
alter table public.followups enable row level security;
drop policy if exists followups_public_select on public.followups;
create policy followups_public_select
  on public.followups for select using (true);

alter table public.maintenance_reminders enable row level security;
drop policy if exists maintenance_reminders_public_select on public.maintenance_reminders;
create policy maintenance_reminders_public_select
  on public.maintenance_reminders for select using (true);

do $$
begin
  alter publication supabase_realtime add table public.jobs;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.agent_events;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.job_requests;
exception when duplicate_object then null;
end $$;
