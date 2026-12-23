-- A student's song request starts as pending and unreviewed. The INSERT policy
-- checked only student_id, so a request could be sent already "approved", with
-- a reviewer, review notes or a linked song. Same policy name, stricter check.

drop policy if exists "Students can create requests" on public.song_requests;

create policy "Students can create requests" on public.song_requests
  for insert to authenticated
  with check (
    (select public.current_profile_id()) = student_id
    and status = 'pending'
    and reviewed_by is null
    and review_notes is null
    and song_id is null
  );
