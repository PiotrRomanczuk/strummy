-- A student reads the profile of a teacher they work with now, not only of one
-- who has already given them a lesson.
--
-- profiles_select_own_teacher looked for a non-deleted lesson between the two.
-- Since 20261203130000 the collaboration is a row of its own, and it can start
-- without a lesson: a teacher adds a student, or an admin assigns one, and
-- gives homework first. That homework showed no teacher name, because the
-- student could not read the teacher's profile.
--
-- Added: an active collaboration (ended_at is null) is enough. The lesson rule
-- is unchanged, so a student still sees who taught their past lessons after a
-- collaboration ended. Both subqueries run with the student's own rights:
-- lessons and teacher_student_links let them read their own rows. As before,
-- no is_teacher check: the studio owner teaches as an admin (20260727150000).
--
-- Additive: one policy, dropped and created again under the same name.

drop policy if exists profiles_select_own_teacher on public.profiles;

create policy profiles_select_own_teacher on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
        from public.lessons l
       where l.teacher_id = profiles.id
         and l.student_id = (select public.current_profile_id())
         and l.deleted_at is null
    )
    or exists (
      select 1
        from public.teacher_student_links k
       where k.teacher_id = profiles.id
         and k.student_id = (select public.current_profile_id())
         and k.ended_at is null
    )
  );
