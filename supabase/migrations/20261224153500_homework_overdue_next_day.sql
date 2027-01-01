-- Homework list: overdue from the day after the due date, open before finished.
--
-- Two changes to the read model public.assignment_list_items; columns, their
-- types and the row-level security stay as they were.
--
-- 1. effective_status: homework becomes 'overdue' on the day AFTER its due
--    date, by the Warsaw calendar. due_date is a DATE; compared with now() it
--    counted as midnight UTC, so homework due today read as overdue from one or
--    two o'clock that morning. The parent portal, the teacher's home page and
--    the overdue mail already use the next day. calculateAssignmentStatus in
--    schemas/AssignmentSchema.ts holds the same rule for the detail page.
-- 2. attention_rank (the default ordering) gets a third group: 0 overdue,
--    1 other open homework, 2 finished (completed or cancelled). Finished rows
--    shared the open group and, being older, came first: with 50 of them a new
--    task was not on the first page of the student's list.
--
-- Additive and idempotent: same view name and columns, read by the running code
-- as before.

create or replace view public.assignment_list_items
with (security_invoker = true) as
select
  a.id,
  a.title,
  a.status,
  a.due_date,
  a.teacher_id,
  a.student_id,
  a.song_id,
  a.created_at,
  a.updated_at,
  a.checklist,
  a.description,
  a.deleted_at,
  e.effective_status,
  -- default ordering: 0 = overdue, 1 = other open homework, 2 = finished
  case
    when e.effective_status = 'overdue' then 0
    when e.effective_status in ('completed', 'cancelled') then 2
    else 1
  end as attention_rank,
  -- order used when sorting by status
  case e.effective_status
    when 'overdue' then 0
    when 'not_started' then 1
    when 'in_progress' then 2
    when 'completed' then 3
    else 4
  end as status_rank
from public.assignments a
cross join lateral (
  select case
    when a.status in ('completed', 'cancelled') then a.status::text
    when a.due_date < (now() at time zone 'Europe/Warsaw')::date then 'overdue'
    else a.status::text
  end as effective_status
) e;

comment on view public.assignment_list_items is
  'Assignments list read model: effective status (overdue from the day after due_date, Warsaw) and ordering ranks. RLS of public.assignments applies (security_invoker).';

revoke all on public.assignment_list_items from public, anon;
grant select on public.assignment_list_items to authenticated, service_role;
