-- Notification queue: a repeated pending entry is dropped, not an error.
--
-- 20261207221000 added uq_notification_queue_one_pending_per_entity. The SQL
-- producers insert without ON CONFLICT, so on dev a second update of a lesson
-- to COMPLETED (tr_notify_lesson_completed → lesson_recap) failed the whole
-- lesson UPDATE with 23505 (2026-12-07, RLS job of PR #1341).
--
-- Producers of notification_queue rows:
--   SQL  tr_notify_lesson_completed (lessons, lesson_recap)
--        tr_notify_student_welcome  (profiles, student_welcome)
--        tr_notify_student_joined   (auth.users, student_joined)
--        transfer_shadow_profile_references (UPDATE recipient_profile_id)
--   app  lib/notifications/queue-notification.ts (all cron/action producers)
--
-- Chosen behaviour: "do nothing" for the duplicate, in ONE place — a BEFORE
-- trigger on the table — instead of ON CONFLICT in every producer. The trigger
-- covers producers added later, and a later CREATE OR REPLACE of a producer
-- (e.g. 20261207200200 re-creates tr_notify_lesson_completed) cannot undo it.
--   INSERT of a duplicate pending row  → the row is skipped (RETURN NULL).
--   UPDATE that would create one (shadow → real profile transfer)
--                                      → that row becomes 'cancelled'.
-- The unique index stays as the guard for two inserts racing in parallel.
-- Additive and idempotent.

create or replace function public.notification_queue_skip_duplicate_pending()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.status <> 'pending' or new.entity_id is null or not new.dedup_pending then
    return new;
  end if;

  if exists (
    select 1
      from public.notification_queue q
     where q.status = 'pending'
       and q.dedup_pending
       and q.notification_type = new.notification_type
       and q.recipient_profile_id = new.recipient_profile_id
       and q.entity_type = new.entity_type
       and q.entity_id = new.entity_id
       and q.id <> new.id
  ) then
    if tg_op = 'INSERT' then
      return null;
    end if;
    new.status := 'cancelled';
  end if;

  return new;
end;
$function$;

comment on function public.notification_queue_skip_duplicate_pending() is
  'Drops a duplicate pending queue row on insert and cancels one created by an update (one pending row per type, recipient and entity).';

revoke execute on function public.notification_queue_skip_duplicate_pending() from public, anon, authenticated;

drop trigger if exists tr_notification_queue_skip_duplicate_pending on public.notification_queue;
create trigger tr_notification_queue_skip_duplicate_pending
  before insert or update of status, recipient_profile_id, notification_type, entity_type, entity_id, dedup_pending
  on public.notification_queue
  for each row
  execute function public.notification_queue_skip_duplicate_pending();
