-- Deleting a theory course or a chapter (OpenProject #3432).
--
-- Deleting is soft (`deleted_at`) and the read policies hide a deleted row. An
-- update must leave a row its author can still read, so the app cannot set
-- `deleted_at` through the table. These two functions do it, for the author of
-- the course and for an admin; the read policies stay as they are.
--
-- Both return false when nothing was deleted: an unknown row, one already
-- deleted and somebody else's course look the same to the caller.
--
-- Additive and idempotent.

-- The chapters go with the course, stamped with the same time: a student with
-- access would otherwise still read them by id.
create or replace function public.theory_delete_course(p_course_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
begin
  if not (
    public.is_admin()
    or (public.is_teacher() and public.is_theory_course_owner(p_course_id))
  ) then
    return false;
  end if;

  update public.theoretical_courses
  set deleted_at = v_now
  where id = p_course_id
    and deleted_at is null;
  if not found then
    return false;
  end if;

  update public.theoretical_lessons
  set deleted_at = v_now
  where course_id = p_course_id
    and deleted_at is null;
  return true;
end;
$$;

create or replace function public.theory_delete_lesson(p_lesson_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (
    public.is_admin()
    or (public.is_teacher() and public.is_theory_lesson_course_owner(p_lesson_id))
  ) then
    return false;
  end if;

  update public.theoretical_lessons
  set deleted_at = now()
  where id = p_lesson_id
    and deleted_at is null;
  return found;
end;
$$;

comment on function public.theory_delete_course(uuid) is
  'The author or an admin soft-deletes a course with its chapters. False when nothing was deleted.';
comment on function public.theory_delete_lesson(uuid) is
  'The author of the course or an admin soft-deletes a chapter. False when nothing was deleted.';

revoke all on function public.theory_delete_course(uuid) from public, anon;
revoke all on function public.theory_delete_lesson(uuid) from public, anon;
grant execute on function public.theory_delete_course(uuid) to authenticated;
grant execute on function public.theory_delete_lesson(uuid) to authenticated;
