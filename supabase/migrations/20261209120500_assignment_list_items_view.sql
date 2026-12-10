-- Assignments list read model: the effective status (overdue derived at read
-- time, same rule as calculateAssignmentStatus in schemas/AssignmentSchema.ts)
-- and the "needs attention" ranks as columns, so the list filters, counts,
-- sorts and pages in the database instead of loading 500 rows into memory.
--
-- security_invoker: the view reads public.assignments with the caller's
-- rights, so the table's RLS policies apply unchanged.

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
  -- 0 = overdue first, 1 = everything else (default ordering)
  case when e.effective_status = 'overdue' then 0 else 1 end as attention_rank,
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
    when a.due_date is not null and a.due_date < now() then 'overdue'
    else a.status::text
  end as effective_status
) e;

comment on view public.assignment_list_items is
  'Assignments list read model: effective status and ordering ranks. RLS of public.assignments applies (security_invoker).';

revoke all on public.assignment_list_items from public, anon;
grant select on public.assignment_list_items to authenticated, service_role;
