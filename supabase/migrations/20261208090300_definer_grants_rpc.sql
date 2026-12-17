-- Migration: EXECUTE grants of SECURITY DEFINER RPCs and RLS helpers
-- ============================================================================
-- Date: 2026-12-07. Standard: docs/BACKEND_STANDARDS.md rule 18.
--
-- A SECURITY DEFINER function is not fenced by RLS: its grant is the only
-- fence. Every function here pins search_path in its definition already; this
-- file states who may call each one, and nobody else may.
--
-- Signed-in users (and the service role):
--   * add_song_to_my_repertoire, remove_song_from_my_repertoire — a student's
--     own repertoire (app/actions/repertoire.ts, the caller's session);
--   * can_access_lesson, can_manage_lesson, is_child_of_parent, is_parent,
--     is_student, is_theory_course_owner, teacher_teaches_student,
--     current_user_roles — helpers of policies that apply `to authenticated`
--     only, and of lib/access/teacher-student-check.ts.
-- Service role only:
--   * check_and_record_auth_rate_limit — sign-in rate limiting runs with the
--     admin client (lib/auth/rate-limiter.ts).
-- Deliberately open to anon:
--   * submit_teacher_lead — the public "for teachers" form is sent before
--     anyone signs in (app/actions/teacher-leads.ts, session client of a
--     visitor). The function validates its input and only inserts a lead.
--
-- The helpers that policies still apply to every role (is_admin, is_teacher,
-- is_admin_or_teacher, current_profile_id, is_demo_profile,
-- is_development_viewer) follow once those policies apply `to authenticated`.
--
-- Additive: revokes and grants only. Safe to re-run.
-- ============================================================================

-- Signed-in users -------------------------------------------------------------

revoke all on function public.add_song_to_my_repertoire(uuid) from public, anon;
revoke all on function public.remove_song_from_my_repertoire(uuid) from public, anon;
grant execute on function public.add_song_to_my_repertoire(uuid) to authenticated;
grant execute on function public.remove_song_from_my_repertoire(uuid) to authenticated;

revoke all on function public.can_access_lesson(uuid) from public, anon;
revoke all on function public.can_manage_lesson(uuid) from public, anon;
revoke all on function public.is_child_of_parent(uuid) from public, anon;
revoke all on function public.is_parent() from public, anon;
revoke all on function public.is_student() from public, anon;
revoke all on function public.is_theory_course_owner(uuid) from public, anon;
revoke all on function public.teacher_teaches_student(uuid, uuid) from public, anon;
revoke all on function public.current_user_roles() from public, anon;

grant execute on function public.can_access_lesson(uuid) to authenticated, service_role;
grant execute on function public.can_manage_lesson(uuid) to authenticated, service_role;
grant execute on function public.is_child_of_parent(uuid) to authenticated, service_role;
grant execute on function public.is_parent() to authenticated, service_role;
grant execute on function public.is_student() to authenticated, service_role;
grant execute on function public.is_theory_course_owner(uuid) to authenticated, service_role;
grant execute on function public.teacher_teaches_student(uuid, uuid) to authenticated, service_role;
grant execute on function public.current_user_roles() to authenticated, service_role;

-- Service role only -----------------------------------------------------------

revoke all on function public.check_and_record_auth_rate_limit(text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.check_and_record_auth_rate_limit(text, text, bigint) to service_role;

-- Deliberately open to anon (see header) ----------------------------------------

revoke all on function public.submit_teacher_lead(text, text, text, text, text, text, boolean, text, text)
  from public;
grant execute on function public.submit_teacher_lead(text, text, text, text, text, text, boolean, text, text)
  to anon, authenticated, service_role;
