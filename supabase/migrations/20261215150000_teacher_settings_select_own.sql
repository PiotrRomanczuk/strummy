-- A teacher reads only their own teacher_settings (OpenProject #3734, audit of
-- dev 2026-12-15, E5).
--
-- teacher_settings_select admitted every teacher to every row, so any teacher
-- could list the studio name, city and tagline of all the others. Nothing in
-- the app reads another teacher's settings: onboarding writes them with the
-- service role and the teacher's own screens read their own row. Admins keep
-- reading everything.
--
-- Drop-then-recreate of the same policy name. Safe to re-run.

drop policy if exists teacher_settings_select on public.teacher_settings;
create policy teacher_settings_select on public.teacher_settings
  for select to authenticated
  using (
    (select public.is_admin())
    or profile_id = (select public.current_profile_id())
  );
