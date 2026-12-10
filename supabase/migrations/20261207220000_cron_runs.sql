-- cron_runs: one row per cron run and per job inside it (OpenProject: CRUD: przebiegi cronów).
--
-- Why: the daily dispatcher (app/api/cron/dispatcher/route.ts) left its result only in
-- the HTTP response and the logs, and nothing stopped two runs from overlapping
-- (Vercel Hobby may start it at any minute of the hour, and the route can also be
-- called by hand with CRON_SECRET). This table is both:
--   * the history — job, start, end, duration, status, counters, error;
--   * the lock — a partial unique index allows one `running` row per job, so a
--     second dispatcher run that starts while the first is running cannot insert
--     its row and skips instead.
-- A run killed mid-way (maxDuration) leaves its row `running`; the next start marks
-- such rows older than a few minutes `abandoned` before taking the lock
-- (lib/cron/cron-runs.ts), so the lock never blocks forever.
--
-- window_key names the period a run belongs to ('2026-12-07' for a daily job). A job
-- that must do its work once per period (a summary e-mail) looks for a `success` row
-- with its window_key before working.
--
-- Written only by the server (service role). Admins may read (health panel); nobody
-- else. Additive: a new table.

create table if not exists public.cron_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  parent_run_id uuid references public.cron_runs (id) on delete cascade,
  window_key text not null,
  status text not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer,
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cron_runs_status_check
    check (status in ('running', 'success', 'error', 'skipped', 'abandoned')),
  constraint cron_runs_job_not_blank check (length(trim(job)) > 0),
  constraint cron_runs_finished_when_done
    check ((status = 'running') = (finished_at is null))
);

comment on table public.cron_runs is
  'History and lock of cron runs: one row per dispatcher run and per job; one running row per job at a time.';

create unique index if not exists uq_cron_runs_one_running_per_job
  on public.cron_runs (job) where status = 'running';
create index if not exists idx_cron_runs_job_started
  on public.cron_runs (job, started_at desc);
create index if not exists idx_cron_runs_job_window_success
  on public.cron_runs (job, window_key) where status = 'success';
create index if not exists idx_cron_runs_parent_run_id
  on public.cron_runs (parent_run_id);

drop trigger if exists trg_cron_runs_set_updated_at on public.cron_runs;
create trigger trg_cron_runs_set_updated_at
  before update on public.cron_runs
  for each row execute function public.set_updated_at();

alter table public.cron_runs enable row level security;

revoke all on public.cron_runs from public, anon, authenticated;
grant select on public.cron_runs to authenticated;
grant select, insert, update, delete on public.cron_runs to service_role;

drop policy if exists cron_runs_admin_select on public.cron_runs;
create policy cron_runs_admin_select on public.cron_runs
  for select
  to authenticated
  using (public.is_admin());
