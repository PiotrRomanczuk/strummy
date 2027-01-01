-- Exercises, videos and files of a song are added by any teacher, but changed
-- and removed only by the person who added them, or by an admin (owner
-- decision 2026-12-23). The update and delete policies let every teacher
-- change or delete another teacher's entry. A file is attached to a lesson, an
-- assignment or a profile only by a teacher of that student. A row without an author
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

-- Where a teacher may put a file: on a song (the library is shared), on a
-- lesson that is theirs or whose student they teach, on an assignment or a
-- profile of a student they teach. Invoker rights: the lookups run under the
-- caller's own policies, so a lesson or assignment the caller cannot read is a no.
create or replace function public.may_attach_drive_file(p_entity_type text, p_entity_id uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select case p_entity_type
    when 'song' then true
    when 'lesson' then exists (
      select 1 from public.lessons l
       where l.id = p_entity_id
         and l.deleted_at is null
         and (
           l.teacher_id = public.current_profile_id()
           or public.teacher_teaches_student(public.current_profile_id(), l.student_id)
         )
    )
    when 'assignment' then exists (
      select 1 from public.assignments a
       where a.id = p_entity_id
         and a.deleted_at is null
         and public.teacher_teaches_student(public.current_profile_id(), a.student_id)
    )
    when 'profile' then public.teacher_teaches_student(public.current_profile_id(), p_entity_id)
    else false
  end;
$$;

revoke all on function public.may_attach_drive_file(text, uuid) from public, anon;
grant execute on function public.may_attach_drive_file(text, uuid) to authenticated, service_role;

drop policy if exists drive_files_insert_staff on public.drive_files;
create policy drive_files_insert_staff on public.drive_files
  for insert to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (
      (select public.is_admin())
      or (
        (select public.is_teacher())
        and public.may_attach_drive_file(entity_type::text, entity_id)
      )
    )
  );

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
    or (
      (select public.is_teacher())
      and uploaded_by = (select auth.uid())
      -- Removing one's own file (deleted_at set) is always allowed: the author
      -- may have stopped teaching the student since. A live row has to sit
      -- where the author may attach.
      and (deleted_at is not null or public.may_attach_drive_file(entity_type::text, entity_id))
    )
  );

-- A file is removed by setting deleted_at, and Postgres checks an updated row
-- against the SELECT policies too: with "deleted_at is null" as the only staff
-- rule no one could ever remove a file (the update was refused). The author
-- and the admin keep seeing a removed row; every reader filters deleted_at.
drop policy if exists drive_files_select_staff on public.drive_files;
create policy drive_files_select_staff on public.drive_files
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and (deleted_at is null or uploaded_by = (select auth.uid()))
    )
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
