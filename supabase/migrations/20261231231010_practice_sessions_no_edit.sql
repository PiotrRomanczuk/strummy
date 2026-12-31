-- A practice session is not edited (OpenProject #2063).
--
-- The practice log stays as it was written (docs/PRD.md, 5.4; decision D-08): a
-- mistake is undone on the same day and logged again. The app has no edit, and
-- the totals on student_repertoire are kept by triggers on INSERT and DELETE, so
-- an edited session would leave them behind.
--
-- No UPDATE policy: an update by a signed-in user matches no rows. The service
-- role and SECURITY DEFINER functions (seeds, anonymize_account) are not subject
-- to policies and write as before. Logging, reading and the same-day undo are
-- not touched. The date guard (practice_sessions_guard_created_at) stays: it
-- also dates every new session.
--
-- Safe to re-run. No running code updates this table.

drop policy if exists practice_sessions_update_own on public.practice_sessions;
