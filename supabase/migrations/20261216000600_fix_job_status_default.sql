-- Idempotent fix for jobs.status default, status check constraint, and broken requested jobs without a provider

alter table public.jobs
  alter column status set default 'diagnosed';

update public.jobs
set status = 'diagnosed'
where status = 'requested'
  and provider_id is null;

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
