-- A student sees the teacher's recordings of a song that came with homework.
--
-- song_recordings_select (20261228210000) took a song as given to the student
-- when it is in their repertoire or in one of their lessons. Homework gives
-- songs too, in two ways: as the song of the homework (assignments.song_id)
-- and as an exercise linked to a step of its checklist (checklist[].song_id).
-- A song given only that way opened from the homework without its recordings.
--
-- Homework that was deleted or cancelled gives nothing any more, as on the
-- student's home page. The lookup filters both itself: a student can still
-- read such a row of their own.
--
-- The rest of the policy is unchanged: staff read all, a demo account reads
-- none, a parent reads none, and nothing shows of a deleted song.
--
-- Safe to re-run. Touches no data, grant or index: the student's homework is
-- found through ix_assignments_student.

drop policy if exists song_recordings_select on public.song_recordings;
create policy song_recordings_select on public.song_recordings
  for select to authenticated
  using (
    not (select public.is_demo_account())
    and (
      (select public.is_admin_or_teacher())
      or (
        (select public.is_student())
        -- Read with the student's own rights on songs: nothing of a deleted song.
        and exists (select 1 from public.songs s where s.id = song_recordings.song_id)
        and (
          exists (
            select 1
              from public.student_repertoire sr
             where sr.song_id = song_recordings.song_id
               and sr.student_id = (select public.current_profile_id())
          )
          or exists (
            select 1
              from public.lesson_songs ls
              join public.lessons l on l.id = ls.lesson_id
             where ls.song_id = song_recordings.song_id
               and l.student_id = (select public.current_profile_id())
               and l.deleted_at is null
          )
          or exists (
            select 1
              from public.assignments a
             where a.student_id = (select public.current_profile_id())
               and a.deleted_at is null
               and a.status <> 'cancelled'
               and (
                 a.song_id = song_recordings.song_id
                 or a.checklist @> jsonb_build_array(
                   jsonb_build_object('song_id', song_recordings.song_id)
                 )
               )
          )
        )
      )
    )
  );
