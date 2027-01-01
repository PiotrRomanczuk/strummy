-- A teacher assigns homework only to a student they teach. Admins are unrestricted.
--
-- Until now assignments_insert_teacher pinned only teacher_id to the caller, and assignments_update_teacher let a
-- teacher move one of their own assignments to any student id. Lessons were narrowed the same way in
-- 20261125200000 and the per-student side tables in 20261127140000.
--
-- "Own student" is the database's one definition, public.teacher_teaches_student(teacher, student) (SECURITY
-- DEFINER, so it sees other teachers' rows too): today a non-deleted lesson together, after
-- 20261203130000_teacher_student_links an active link. The "nobody teaches this student yet" half of
-- may_teach_student() is deliberately not used: an assignment does not make a teacher teach a student, so it
-- would let any teacher reach a student nobody has taken on.
--
-- Additive: the two policies are dropped and recreated under the same names, commands and roles.

drop policy if exists assignments_insert_teacher on public.assignments;
create policy assignments_insert_teacher on public.assignments
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and teacher_id = (select public.current_profile_id())
      and public.teacher_teaches_student((select public.current_profile_id()), student_id)
    )
  );

drop policy if exists assignments_update_teacher on public.assignments;
create policy assignments_update_teacher on public.assignments
  for update to authenticated
  using ((select public.is_admin()) or teacher_id = (select public.current_profile_id()))
  with check (
    (select public.is_admin())
    or (
      teacher_id = (select public.current_profile_id())
      and public.teacher_teaches_student((select public.current_profile_id()), student_id)
    )
  );
