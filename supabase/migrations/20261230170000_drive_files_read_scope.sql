-- Who reads a file: whoever uploaded it, an admin, every teacher for a file on a
-- song (the library is shared). A file on a lesson: the teacher of that lesson,
-- also after the collaboration ended, like the lesson itself. A file on an
-- assignment or a profile: a teacher the student is with now.
-- The rule is the one for attaching (may_attach_drive_file, 20261224100000); it looks lessons and assignments up
-- under the caller's own policies, so what the caller cannot read has no files.
-- Students keep their own policy (drive_files_select_student).
--
-- The uploader and the admin also see a removed row: Postgres checks an updated
-- row against the SELECT policies, so without it nobody could set deleted_at.

drop policy if exists drive_files_select_staff on public.drive_files;
create policy drive_files_select_staff on public.drive_files
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and (
        uploaded_by = (select auth.uid())
        or (deleted_at is null and public.may_attach_drive_file(entity_type::text, entity_id))
      )
    )
  );
