-- Homework checklist: a tick on a missing assignment or step answers 404.
--
-- Both tick functions raised no_data_found (P0002), which PostgREST reports as
-- HTTP 500, a server fault. PT404 is its own way to ask for a status: the same
-- refusal, the same message, HTTP 404.
--
-- Everything else in the two bodies is unchanged
-- (20261224152400_student_tick_on_or_off.sql, 20261224151900_toggle_checklist_item.sql).
-- No code reads the old error code. Same signatures, idempotent.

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
    raise exception 'Assignment not found' using errcode = 'PT404';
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
    raise exception 'Checklist item not found' using errcode = 'PT404';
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
    raise exception 'Assignment not found' using errcode = 'PT404';
  end if;

  if not exists (
    select 1 from jsonb_array_elements(v_checklist) step where step ->> 'id' = p_item_id
  ) then
    raise exception 'Checklist item not found' using errcode = 'PT404';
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

revoke all on function public.toggle_checklist_item(uuid, text, boolean) from public, anon;
grant execute on function public.toggle_checklist_item(uuid, text, boolean)
  to authenticated, service_role;
