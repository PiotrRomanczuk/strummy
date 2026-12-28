-- Undo of a practice session: "today" is the studio's day.
--
-- practice_sessions_delete_own_today compared UTC days, while every screen
-- shows Europe/Warsaw. A session logged between 00:00 and 01:00 (in summer
-- 02:00) belonged to the day before: from 01:00 (02:00) on its "Undo" button
-- answered "only the same day". In those same hours a session from before
-- midnight could still be removed.
--
-- Only the comparison of days changes: same policy name, same role, own
-- sessions only. Idempotent.

drop policy if exists practice_sessions_delete_own_today on public.practice_sessions;
create policy practice_sessions_delete_own_today on public.practice_sessions
  for delete
  to authenticated
  using (
    student_id = (select public.current_profile_id())
    and (created_at at time zone 'Europe/Warsaw')::date
        = (now() at time zone 'Europe/Warsaw')::date
  );
