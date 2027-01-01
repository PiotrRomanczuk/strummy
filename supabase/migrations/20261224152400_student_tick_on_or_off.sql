-- Homework checklist: a student's tick is either on or off.
--
-- student_toggle_checklist_item sets the done flag of one step. It now refuses
-- a call that carries no value for the flag. Who may call it, what it changes
-- and its errors stay as defined in 20260727100000_identity_model_rls_fixes.sql;
-- the rest of the body is that definition unchanged.
--
-- Same signature, additive and idempotent. The app always sends true or false.

create or replace function public.student_toggle_checklist_item(
  p_assignment_id uuid,
  p_item_id text,
  p_done boolean
)
returns public.assignments
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_assignment public.assignments;
  v_found boolean;
begin
  if p_done is null then
    raise exception 'A step is either done or not done' using errcode = 'check_violation';
  end if;

  select * into v_assignment
  from public.assignments
  where id = p_assignment_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Assignment not found' using errcode = 'no_data_found';
  end if;

  if v_assignment.student_id is distinct from public.current_profile_id() then
    raise exception 'Not authorized to update this assignment' using errcode = 'insufficient_privilege';
  end if;

  -- The item must already exist; students cannot add items.
  select exists (
    select 1 from jsonb_array_elements(v_assignment.checklist) e
    where e->>'id' = p_item_id
  ) into v_found;

  if not v_found then
    raise exception 'Checklist item not found' using errcode = 'no_data_found';
  end if;

  -- Rebuild the array flipping ONLY the matching item's `done` flag. Text,
  -- ordering, and membership are preserved verbatim, so a student can never
  -- rewrite content through this path.
  update public.assignments
  set checklist = (
        select jsonb_agg(
          case when e->>'id' = p_item_id
            then jsonb_set(e, '{done}', to_jsonb(p_done))
            else e
          end
          order by ord
        )
        from jsonb_array_elements(checklist) with ordinality as t(e, ord)
      ),
      updated_at = now()
  where id = p_assignment_id
  returning * into v_assignment;

  return v_assignment;
end;
$function$;

revoke all on function public.student_toggle_checklist_item(uuid, text, boolean) from public, anon;
grant execute on function public.student_toggle_checklist_item(uuid, text, boolean)
  to authenticated, service_role;
