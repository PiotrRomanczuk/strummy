-- A queued lesson recap is sent only while the lesson is completed, not deleted
-- and still the same student's.
--
-- tr_notify_lesson_completed queues a lesson_recap 30 minutes ahead when a
-- lesson is completed, and nothing took it back: a lesson set back to another
-- status, deleted or moved to another student in that time was still
-- summarised to the student it was queued for. This trigger cancels the pending
-- row in those three cases. Completing the lesson again queues a new recap,
-- with the notes and songs of that moment.
--
-- The row is found the way lib/services/lesson-summary.ts finds it: type
-- lesson_recap, entity 'lesson', the lesson's id, status pending.
-- tr_notify_lesson_completed is not touched. Triggers of one kind fire in name
-- order, so tr_lessons_cancel_recap runs before tr_lessons_notify_completed: one
-- update that both moves and completes a lesson keeps the recap it queues.
--
-- Additive: a new function and trigger. Works with the code running before it;
-- safe to re-run.

create or replace function public.tr_cancel_pending_lesson_recap()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  update public.notification_queue
     set status = 'cancelled',
         processed_at = now()
   where notification_type = 'lesson_recap'
     and entity_type = 'lesson'
     and entity_id = old.id
     and status = 'pending';
  return null;
end;
$function$;

comment on function public.tr_cancel_pending_lesson_recap() is
  'Cancels the pending recap of a lesson that is no longer completed, was deleted or was moved to another student.';

revoke all on function public.tr_cancel_pending_lesson_recap() from public, anon, authenticated;

drop trigger if exists tr_lessons_cancel_recap on public.lessons;
create trigger tr_lessons_cancel_recap
  after update of status, student_id, deleted_at on public.lessons
  for each row
  when (
    (old.status = 'COMPLETED' and new.status is distinct from old.status)
    or old.student_id is distinct from new.student_id
    or (old.deleted_at is null and new.deleted_at is not null)
  )
  execute function public.tr_cancel_pending_lesson_recap();
