-- Homework checklist: a teacher's tick changes one step, under a row lock.
--
-- Why: the app saved a teacher's or admin's tick by writing back the whole list
-- it had read a moment earlier. Two ticks at the same moment, the student's and
-- the teacher's or two of the teacher's, then kept only the last one. The
-- student's path, student_toggle_checklist_item, locks the row and changes one
-- step; this is the same for the teacher's side.
--
-- SECURITY INVOKER on purpose: the caller's own rights and the policies of
-- public.assignments decide. assignments_update_teacher lets the owning teacher
-- and an admin through; for anyone else no row can be locked and the call ends
-- in "not found". Nobody can change more than before.
--
-- Additive and idempotent. The running code does not call it and is unaffected.

create or replace function public.toggle_checklist_item(
  p_assignment_id uuid,
  p_item_id text,
  p_done boolean
)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $function$
declare
  v_checklist jsonb;
begin
  if p_done is null then
    raise exception 'A step is either done or not done' using errcode = 'check_violation';
  end if;

  -- FOR UPDATE waits for a tick being saved right now and then reads its result.
  select a.checklist into v_checklist
    from public.assignments a
   where a.id = p_assignment_id and a.deleted_at is null
     for update;
  if not found then
    raise exception 'Assignment not found' using errcode = 'no_data_found';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(v_checklist) step where step ->> 'id' = p_item_id
  ) then
    raise exception 'Checklist item not found' using errcode = 'no_data_found';
  end if;

  update public.assignments a
     set checklist = (
           select jsonb_agg(
                    case when step ->> 'id' = p_item_id
                      then jsonb_set(step, '{done}', to_jsonb(p_done))
                      else step
                    end
                    order by position
                  )
             from jsonb_array_elements(v_checklist) with ordinality as t(step, position)
         )
   where a.id = p_assignment_id;
end;
$function$;

comment on function public.toggle_checklist_item(uuid, text, boolean) is
  'Sets the done flag of one checklist step under a row lock, with the caller''s own rights '
  '(owning teacher or admin through RLS). Students use student_toggle_checklist_item.';

revoke all on function public.toggle_checklist_item(uuid, text, boolean) from public, anon;
grant execute on function public.toggle_checklist_item(uuid, text, boolean)
  to authenticated, service_role;
