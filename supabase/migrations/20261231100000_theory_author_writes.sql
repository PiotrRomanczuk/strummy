-- A theory course is written by its author or an admin (OpenProject #1485).
--
-- A teacher adds a course in their own name, and chapters and access to their
-- own courses. Every teacher still reads every course. Idempotent: each policy
-- is dropped and created under the same name.

drop policy if exists tc_insert on public.theoretical_courses;
create policy tc_insert on public.theoretical_courses
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and created_by = (select public.current_profile_id())
    )
  );

drop policy if exists tl_insert on public.theoretical_lessons;
create policy tl_insert on public.theoretical_lessons
  for insert to authenticated
  with check (
    (select public.is_admin())
    or ((select public.is_teacher()) and public.is_theory_course_owner(course_id))
  );

-- An author signs a grant with their own name too.
drop policy if exists tca_insert on public.theoretical_course_access;
create policy tca_insert on public.theoretical_course_access
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and public.is_theory_course_owner(course_id)
      and granted_by = (select public.current_profile_id())
    )
  );
