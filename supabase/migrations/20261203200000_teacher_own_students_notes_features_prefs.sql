-- A teacher reads and changes the private notes, feature access and preferences of their own students only
-- (OpenProject 1477, maps 1451 and 1456). Admins keep full access.
--
-- 20261127140000_teacher_own_students_side_tables.sql left these three tables out: their staff policies checked
-- only is_admin()/is_teacher(), so every teacher reached every student's rows. "Own student" is
-- public.teacher_teaches_student(teacher, student), which reads the active rows of teacher_student_links
-- (20261203130000), the same helper the other side tables use.
--
-- Each policy is dropped and recreated under the same name and command. Student, parent and self policies
-- ("Users can … own preferences", user_preferences_select_parent) are not touched.

-- student_private_notes: staff read (writes go through the profiles.notes trigger, SECURITY DEFINER) -----------

drop policy if exists student_private_notes_select_staff on public.student_private_notes;
create policy student_private_notes_select_staff on public.student_private_notes
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), profile_id))
  );

-- student_feature_access: read (staff + the student), staff insert / delete ------------------------------------

drop policy if exists student_feature_access_select on public.student_feature_access;
create policy student_feature_access_select on public.student_feature_access
  for select to authenticated
  using (
    (select public.is_admin())
    or student_id = (select public.current_profile_id())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

drop policy if exists student_feature_access_insert_staff on public.student_feature_access;
create policy student_feature_access_insert_staff on public.student_feature_access
  for insert to authenticated
  with check (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

drop policy if exists student_feature_access_delete_staff on public.student_feature_access;
create policy student_feature_access_delete_staff on public.student_feature_access
  for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), student_id))
  );

-- user_preferences: teacher read ---------------------------------------------------------------------------------

drop policy if exists user_preferences_select_teacher on public.user_preferences;
create policy user_preferences_select_teacher on public.user_preferences
  for select to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher())
        and public.teacher_teaches_student((select public.current_profile_id()), profile_id))
  );
