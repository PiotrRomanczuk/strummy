-- A teacher sees and changes only their own students' practice sessions and repertoire; a student changes only
-- the notes and difficulty of their own repertoire rows (OpenProject 1482, 1483). Admins keep full access.
--
-- Same pattern as 20261127140000_teacher_own_students_side_tables.sql, which left these two tables out: the staff
-- policies checked only is_admin_or_teacher(), so every teacher reached every student's rows. "Own student" is
-- public.teacher_teaches_student(teacher, student) (SECURITY DEFINER), the same helper the side tables use, so a
-- change to how membership is defined reaches these policies too.
--
-- Each staff policy is dropped and recreated under the same name and command, `to authenticated` instead of
-- public (anon has no profile, so it never passed is_admin_or_teacher()). Student and parent policies and the
-- demo-cohort restrictive policies are not touched.
--
-- Student column limit: sr_update_own_notes lets a student update their own row, and RLS cannot limit columns per
-- row owner, so until now "notes and difficulty only" lived only in app/actions/repertoire.ts. A BEFORE UPDATE
-- trigger now enforces it for direct writes by a student (current_user = 'authenticated' and neither admin nor
-- teacher). SECURITY DEFINER paths (practice aggregation, lesson sync, the student's own "want to learn" RPC) run
-- as the function owner and are unaffected; so are admins, teachers and the service role.

-- practice_sessions: staff read ------------------------------------------------------------------------------

drop policy if exists practice_sessions_select_staff on public.practice_sessions;
create policy practice_sessions_select_staff on public.practice_sessions
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

-- student_repertoire: staff read / insert / update / delete --------------------------------------------------

drop policy if exists sr_select_admin_teacher on public.student_repertoire;
create policy sr_select_admin_teacher on public.student_repertoire
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

drop policy if exists sr_insert_admin_teacher on public.student_repertoire;
create policy sr_insert_admin_teacher on public.student_repertoire
  for insert to authenticated
  with check (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

drop policy if exists sr_update_admin_teacher on public.student_repertoire;
create policy sr_update_admin_teacher on public.student_repertoire
  for update to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  )
  with check (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

drop policy if exists sr_delete_admin_teacher on public.student_repertoire;
create policy sr_delete_admin_teacher on public.student_repertoire
  for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

-- student_repertoire: a student changes only student_notes and difficulty_rating ------------------------------

create or replace function public.fn_student_repertoire_student_columns()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if current_user <> 'authenticated' or public.is_admin() or public.is_teacher() then
    return new;
  end if;
  -- updated_at is maintained by tr_student_repertoire_updated_at.
  if (to_jsonb(new) - 'student_notes' - 'difficulty_rating' - 'updated_at')
     is distinct from (to_jsonb(old) - 'student_notes' - 'difficulty_rating' - 'updated_at') then
    raise exception 'students can change only student_notes and difficulty_rating in their repertoire'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.fn_student_repertoire_student_columns() is
  'BEFORE UPDATE on student_repertoire: a direct write by a student may change only student_notes and '
  'difficulty_rating. SECURITY DEFINER callers, admins, teachers and the service role pass.';

revoke all on function public.fn_student_repertoire_student_columns() from public, anon, authenticated;

drop trigger if exists tr_student_repertoire_student_columns on public.student_repertoire;
create trigger tr_student_repertoire_student_columns
  before update on public.student_repertoire
  for each row execute function public.fn_student_repertoire_student_columns();
