alter table public.jobs drop constraint if exists jobs_status_check;

alter table public.jobs
  add constraint jobs_status_check check (
    status in (
      'pending',
      'diagnosed',
      'matched',
      'requested',
      'accepted',
      'on_the_way',
      'in_progress',
      'completed',
      'cancelled'
    )
  );
