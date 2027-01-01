-- Notification queue: claim a batch before sending, one pending row per entity.
--
-- Why: get_pending_notifications (20261011170000) locks its rows FOR UPDATE SKIP
-- LOCKED, but the lock ends when the RPC returns and the row stays `pending`
-- until the mail is sent. Two drains at once (the daily dispatcher, a direct call
-- of /api/cron/process-notification-queue, the planned timer of PR #1230) read
-- the same rows and both send. Nothing stopped a producer that runs twice from
-- queueing the same reminder twice either: the table had no unique index.
--
-- 1. claimed_at: claim_pending_notifications() stamps the rows it returns in the
--    same statement that selects them, so a parallel drain skips them. A claim
--    older than p_claim_ttl_seconds (default 10 min — a drain dies at 60 s) is
--    void, so rows of a killed drain are sent by the next one. Status stays
--    `pending` until the processor records the outcome, as before.
-- 2. uq_notification_queue_one_pending_per_entity: one `pending` row per
--    (type, recipient, entity). queueNotification treats the unique violation as
--    "already queued". Rows that exist when this migration runs are outside the
--    index on purpose (dedup_pending = false): production may hold duplicates
--    this migration cannot see, and it must not fail on them nor delete
--    anything (dev had 0 pending duplicates on 2026-12-07, 22 groups across
--    other statuses). Every row inserted afterwards gets dedup_pending = true.
--
-- get_pending_notifications stays (expand → contract); the app stops calling it.
-- Additive and idempotent.

alter table public.notification_queue
  add column if not exists claimed_at timestamptz;

comment on column public.notification_queue.claimed_at is
  'When a drain took this pending row (claim_pending_notifications); a claim older than its ttl is void.';

-- Existing rows: false (metadata-only add). New rows: true.
alter table public.notification_queue
  add column if not exists dedup_pending boolean not null default false;
alter table public.notification_queue
  alter column dedup_pending set default true;

comment on column public.notification_queue.dedup_pending is
  'Row takes part in uq_notification_queue_one_pending_per_entity; false only for rows older than that index.';

create unique index if not exists uq_notification_queue_one_pending_per_entity
  on public.notification_queue (notification_type, recipient_profile_id, entity_type, entity_id)
  where status = 'pending'
    and entity_id is not null
    and dedup_pending;

create or replace function public.claim_pending_notifications(
  p_batch_size integer default 100,
  p_claim_ttl_seconds integer default 600
)
returns table(
  id uuid,
  notification_type notification_type,
  recipient_profile_id uuid,
  recipient_email text,
  template_data jsonb,
  scheduled_for timestamp with time zone,
  priority integer,
  entity_type text,
  entity_id uuid
)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if p_batch_size is null or p_batch_size <= 0
     or p_claim_ttl_seconds is null or p_claim_ttl_seconds <= 0 then
    raise exception 'claim_pending_notifications: positive batch size and ttl are required'
      using errcode = '22023';
  end if;

  return query
  with picked as (
    select nq.id
    from public.notification_queue nq
    where nq.status = 'pending'
      and nq.scheduled_for <= now()
      and (nq.claimed_at is null
           or nq.claimed_at < now() - make_interval(secs => p_claim_ttl_seconds))
    order by nq.priority desc, nq.scheduled_for asc
    limit p_batch_size
    for update skip locked
  ),
  claimed as (
    update public.notification_queue nq
       set claimed_at = now()
      from picked
     where nq.id = picked.id
    returning nq.id, nq.notification_type, nq.recipient_profile_id, nq.template_data,
              nq.scheduled_for, nq.priority, nq.entity_type, nq.entity_id
  )
  select c.id, c.notification_type, c.recipient_profile_id, p.email::text,
         c.template_data, c.scheduled_for, c.priority, c.entity_type, c.entity_id
  from claimed c
  join public.profiles p on p.id = c.recipient_profile_id
  order by c.priority desc, c.scheduled_for asc;
end;
$function$;

comment on function public.claim_pending_notifications(integer, integer) is
  'Returns up to p_batch_size due pending notifications and claims them (claimed_at) so a parallel drain skips them.';

revoke execute on function public.claim_pending_notifications(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_pending_notifications(integer, integer) to service_role;
