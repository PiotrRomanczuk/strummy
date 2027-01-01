-- job_leases: a named, expiring mutex for background jobs (PR #1230 review).
--
-- Why: the notification queue is drained by two triggers that call the same
-- code — the daily Vercel dispatcher (Hobby runs it at any minute of 06:xx) and
-- a systemd timer on uwh every 10 minutes. get_pending_notifications locks its
-- rows only for its own statement (FOR UPDATE SKIP LOCKED inside a function
-- whose transaction ends when the RPC returns), so two drains at once could
-- both read the same `pending` row and send the mail twice; the
-- notification_log dedup does not help, both check it before either writes.
-- The failed-mail retry pass has the same race on notification_log rows.
--
-- A drain now runs only while it holds the lease `notification-queue-drain`
-- (lib/notifications/queue-drain.ts). Acquiring is one INSERT … ON CONFLICT
-- DO UPDATE … WHERE expired: Postgres serialises concurrent attempts on the
-- primary key, so exactly one caller gets the row. The lease expires on its
-- own (ttl longer than the function's maxDuration), so a run killed mid-way
-- blocks the next one for at most the ttl, never forever.
--
-- Service role only, like the other queue functions (20261125190000).
-- Additive and idempotent.
--
-- rls-gate: skip-table public.job_leases service role only; RLS on with no policy denies every other role

create table if not exists public.job_leases (
  name text primary key,
  holder uuid not null,
  acquired_at timestamptz not null default now(),
  expires_at timestamptz not null
);

comment on table public.job_leases is
  'Expiring mutex per background job name; see try_acquire_job_lease().';

alter table public.job_leases enable row level security;
revoke all on public.job_leases from public, anon, authenticated;
grant select, insert, update, delete on public.job_leases to service_role;

create or replace function public.try_acquire_job_lease(
  p_name text,
  p_holder uuid,
  p_ttl_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_holder uuid;
begin
  if p_name is null or p_holder is null or p_ttl_seconds is null or p_ttl_seconds <= 0 then
    raise exception 'try_acquire_job_lease: name, holder and a positive ttl are required'
      using errcode = '22023';
  end if;

  insert into public.job_leases as l (name, holder, acquired_at, expires_at)
  values (p_name, p_holder, now(), now() + make_interval(secs => p_ttl_seconds))
  on conflict (name) do update
    set holder = excluded.holder,
        acquired_at = excluded.acquired_at,
        expires_at = excluded.expires_at
    where l.expires_at <= now()
  returning l.holder into v_holder;

  return v_holder is not distinct from p_holder;
end;
$$;

comment on function public.try_acquire_job_lease(text, uuid, integer) is
  'True when p_holder now holds lease p_name for p_ttl_seconds; false while another holder''s lease is unexpired.';

create or replace function public.release_job_lease(p_name text, p_holder uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_released integer;
begin
  delete from public.job_leases where name = p_name and holder = p_holder;
  get diagnostics v_released = row_count;
  return v_released > 0;
end;
$$;

comment on function public.release_job_lease(text, uuid) is
  'Releases lease p_name only if p_holder holds it; a lease taken over after expiry is left alone.';

revoke execute on function public.try_acquire_job_lease(text, uuid, integer) from public, anon, authenticated;
revoke execute on function public.release_job_lease(text, uuid) from public, anon, authenticated;
grant execute on function public.try_acquire_job_lease(text, uuid, integer) to service_role;
grant execute on function public.release_job_lease(text, uuid) to service_role;
