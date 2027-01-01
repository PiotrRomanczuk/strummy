-- Who logs practice, and for which song.
--
-- A practice session is inserted and changed by the person who practised. The
-- two policies ask for the same three things:
--   1. the session is the caller's own: student_id is their profile id;
--   2. the caller has a role. Practice is logged by a student; a teacher or an
--      admin can keep a log of their own, as the practice page lets them today.
--      A parent reads their child's log and keeps none, and an account without
--      a role has not finished onboarding;
--   3. the song, when the session names one, is a song the caller can open and
--      is not in the bin. "Can open" is the SELECT policy on songs, so a draft
--      counts for the student it was given to (20261224110000), and a later
--      change of that policy reaches this rule too. A session without a song
--      (the form's default) is as good as before.
--
-- fn_aggregate_practice_to_repertoire runs only for a session that was
-- accepted. So practice puts a new song into a student's repertoire under the
-- same conditions as add_song_to_my_repertoire: not a draft of somebody else,
-- not a song from the bin.
--
-- The service role and SECURITY DEFINER functions are not subject to policies
-- and write as before (seeds, anonymize_account). Reading a session and
-- removing it on the same day are not touched.
--
-- Additive: the same two policy names, recreated. Safe to re-run.

drop policy if exists practice_sessions_insert_own on public.practice_sessions;
create policy practice_sessions_insert_own on public.practice_sessions
  for insert to authenticated
  with check (
    student_id = (select public.current_profile_id())
    and ((select public.is_student()) or (select public.is_admin_or_teacher()))
    and (
      song_id is null
      or exists (
        select 1 from public.songs s
         where s.id = practice_sessions.song_id and s.deleted_at is null
      )
    )
  );

drop policy if exists practice_sessions_update_own on public.practice_sessions;
create policy practice_sessions_update_own on public.practice_sessions
  for update to authenticated
  using (student_id = (select public.current_profile_id()))
  with check (
    student_id = (select public.current_profile_id())
    and ((select public.is_student()) or (select public.is_admin_or_teacher()))
    and (
      song_id is null
      or exists (
        select 1 from public.songs s
         where s.id = practice_sessions.song_id and s.deleted_at is null
      )
    )
  );
