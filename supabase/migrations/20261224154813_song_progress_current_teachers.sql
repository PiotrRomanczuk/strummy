-- A teacher reads the progress marks of the students they work with now.
--
-- student_song_progress_select looked for a lesson between the teacher and the
-- student. The collaboration is a row of its own since 20261203130000, and the
-- insert policy already asks for it (may_teach_student), so the two disagreed:
-- a mark for a student without a lesson yet was saved and then not shown.
-- Reading now asks the same question as writing.
--
-- Unchanged: admins, the student and the student's parent read every mark, and
-- no mark is removed. A teacher who works with a student again sees them all.
--
-- Additive: one policy, dropped and created again under the same name.

drop policy if exists student_song_progress_select on public.student_song_progress;

create policy student_song_progress_select on public.student_song_progress
  for select to authenticated
  using (
    (select public.is_admin())
    or student_id = (select public.current_profile_id())
    or (select public.is_child_of_parent(student_id))
    or public.may_teach_student(student_id)
  );
