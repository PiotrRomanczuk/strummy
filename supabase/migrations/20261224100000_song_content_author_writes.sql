-- Exercises, videos and files of a song are added by any teacher, but changed
-- and removed only by the person who added them, or by an admin (owner
-- decision 2026-12-23). The update and delete policies let every teacher
-- change or delete another teacher's entry. A row without an author
-- (song_exercises loaded by the pipeline, an account that was deleted) is the
-- admin's. Same policy names, stricter checks.
--
-- song_exercises.created_by is a profile id; song_videos.uploaded_by and
-- drive_files.uploaded_by are auth user ids.

-- song_exercises ---------------------------------------------------------------

drop policy if exists song_exercises_insert_staff on public.song_exercises;
create policy song_exercises_insert_staff on public.song_exercises
  for insert to authenticated
  with check (
    (select public.is_admin())
    or ((select public.is_teacher()) and created_by = (select public.current_profile_id()))
  );

drop policy if exists song_exercises_update_staff on public.song_exercises;
create policy song_exercises_update_staff on public.song_exercises
  for update to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher()) and created_by = (select public.current_profile_id()))
  )
  with check (
    (select public.is_admin())
    or ((select public.is_teacher()) and created_by = (select public.current_profile_id()))
  );

drop policy if exists song_exercises_delete_staff on public.song_exercises;
create policy song_exercises_delete_staff on public.song_exercises
  for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher()) and created_by = (select public.current_profile_id()))
  );

-- song_videos ------------------------------------------------------------------

drop policy if exists song_videos_insert on public.song_videos;
create policy song_videos_insert on public.song_videos
  for insert to authenticated
  with check (
    (select public.is_admin_or_teacher()) and uploaded_by = (select auth.uid())
  );

drop policy if exists song_videos_update on public.song_videos;
create policy song_videos_update on public.song_videos
  for update to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher()) and uploaded_by = (select auth.uid()))
  )
  with check (
    (select public.is_admin())
    or ((select public.is_teacher()) and uploaded_by = (select auth.uid()))
  );

drop policy if exists song_videos_delete on public.song_videos;
create policy song_videos_delete on public.song_videos
  for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher()) and uploaded_by = (select auth.uid()))
  );

-- drive_files ------------------------------------------------------------------

drop policy if exists drive_files_update_staff on public.drive_files;
create policy drive_files_update_staff on public.drive_files
  for update to authenticated
  using (
    deleted_at is null
    and (
      (select public.is_admin())
      or ((select public.is_teacher()) and uploaded_by = (select auth.uid()))
    )
  )
  with check (
    (select public.is_admin())
    or ((select public.is_teacher()) and uploaded_by = (select auth.uid()))
  );

drop policy if exists drive_files_delete_staff on public.drive_files;
create policy drive_files_delete_staff on public.drive_files
  for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher()) and uploaded_by = (select auth.uid()))
  );

revoke all on public.song_videos from anon;
revoke all on public.drive_files from anon;
revoke all on public.song_exercises from anon;
