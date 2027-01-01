-- The nightly status change of a student and its history entry are one step.
--
-- The job updated profiles.student_status and then inserted into user_history
-- in a second request; when that one failed, the change stayed without a trace.
-- One function does both, so either both are stored or neither.
--
-- Returns false, and writes nothing, when the status is no longer the one the
-- job read. SECURITY INVOKER: only the service role may call it, and it has the
-- rights to both tables itself. Additive and idempotent.

create or replace function public.set_student_status_with_history(
  p_student_id uuid,
  p_from       public.student_status,
  p_to         public.student_status,
  p_notes      text
) returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.profiles
     set student_status = p_to,
         status_changed_at = now()
   where id = p_student_id
     and student_status = p_from;

  if not found then
    return false;
  end if;

  -- changed_by stays empty: the system made the change.
  insert into public.user_history (profile_id, change_type, previous_data, new_data, notes)
  values (
    p_student_id,
    'status_changed',
    jsonb_build_object('student_status', p_from),
    jsonb_build_object('student_status', p_to),
    p_notes
  );

  return true;
end;
$$;

comment on function public.set_student_status_with_history(
  uuid, public.student_status, public.student_status, text
) is
  'Moves a student from one status to another and writes the user_history entry in the same '
  'transaction. Returns false when the status was no longer p_from. Service role only.';

revoke all on function public.set_student_status_with_history(
  uuid, public.student_status, public.student_status, text
) from public, anon, authenticated;
grant execute on function public.set_student_status_with_history(
  uuid, public.student_status, public.student_status, text
) to service_role;
