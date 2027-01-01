-- Migration: policies apply `to authenticated` instead of every role (DB-18)
-- ============================================================================
-- Date: 2026-12-07. Standard: docs/BACKEND_STANDARDS.md rule 17 (one policy per
-- command `to authenticated`).
--
-- A policy created without a TO clause applies to PUBLIC, i.e. to anon as
-- well. Every policy below is recreated under the same name, for the same
-- command, with the same USING / WITH CHECK text — only its role changes:
--   * `to authenticated` for the policies that test the signed-in caller
--     (auth.uid(), current_profile_id(), is_admin() …): for anon they could
--     only ever be false, now they are not evaluated for anon at all;
--   * `to service_role` for the four policies that test
--     `auth.jwt() ->> 'role' = 'service_role'`: they were written for the
--     service role, which bypasses RLS anyway, so they state that intent.
-- No policy in public was deliberately open to anon: "Everyone can view
-- skills" is read only by signed-in code (app/actions/student-skills.ts,
-- lib/services/lesson-transcript-draft-context.ts).
--
-- Drop-then-create of the same name is the idempotency idiom
-- (.claude/rules/migrations.md); the file runs in one transaction, so no
-- moment exists without the policy. Safe to re-run.
-- ============================================================================

-- agent_execution_logs ------------------------------------------------------

drop policy if exists "agent_logs_select_admin" on public.agent_execution_logs;
create policy "agent_logs_select_admin" on public.agent_execution_logs
  as permissive for select to authenticated
  using (is_admin());

-- ai_generations ------------------------------------------------------------

drop policy if exists "ai_generations_delete_admin" on public.ai_generations;
create policy "ai_generations_delete_admin" on public.ai_generations
  as permissive for delete to authenticated
  using (is_admin());

drop policy if exists "ai_generations_select_admin" on public.ai_generations;
create policy "ai_generations_select_admin" on public.ai_generations
  as permissive for select to authenticated
  using (is_admin());

-- ai_usage_stats ------------------------------------------------------------

drop policy if exists "ai_usage_stats_select_admin" on public.ai_usage_stats;
create policy "ai_usage_stats_select_admin" on public.ai_usage_stats
  as permissive for select to authenticated
  using (is_admin());

-- api_keys ------------------------------------------------------------------

drop policy if exists "Users can create their own API keys" on public.api_keys;
create policy "Users can create their own API keys" on public.api_keys
  as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

drop policy if exists "Users can delete their own API keys" on public.api_keys;
create policy "Users can delete their own API keys" on public.api_keys
  as permissive for delete to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "Users can update their own API keys" on public.api_keys;
create policy "Users can update their own API keys" on public.api_keys
  as permissive for update to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "Users can view their own API keys" on public.api_keys;
create policy "Users can view their own API keys" on public.api_keys
  as permissive for select to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "api_keys_delete" on public.api_keys;
create policy "api_keys_delete" on public.api_keys
  as permissive for delete to authenticated
  using ((user_id = auth.uid()));

drop policy if exists "api_keys_insert" on public.api_keys;
create policy "api_keys_insert" on public.api_keys
  as permissive for insert to authenticated
  with check ((user_id = auth.uid()));

drop policy if exists "api_keys_select" on public.api_keys;
create policy "api_keys_select" on public.api_keys
  as permissive for select to authenticated
  using ((user_id = auth.uid()));

drop policy if exists "api_keys_update" on public.api_keys;
create policy "api_keys_update" on public.api_keys
  as permissive for update to authenticated
  using ((user_id = auth.uid()));

-- apple_shortcut_song_import_log --------------------------------------------

drop policy if exists "Users can insert own import logs" on public.apple_shortcut_song_import_log;
create policy "Users can insert own import logs" on public.apple_shortcut_song_import_log
  as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

drop policy if exists "Users can read own import logs" on public.apple_shortcut_song_import_log;
create policy "Users can read own import logs" on public.apple_shortcut_song_import_log
  as permissive for select to authenticated
  using ((auth.uid() = user_id));

-- assignments ---------------------------------------------------------------

drop policy if exists "hide_demo_assignments" on public.assignments;
create policy "hide_demo_assignments" on public.assignments
  as restrictive for select to authenticated
  using ((( SELECT is_development_viewer() AS is_development_viewer) OR (teacher_id = ( SELECT current_profile_id() AS current_profile_id)) OR (student_id = ( SELECT current_profile_id() AS current_profile_id)) OR (NOT (is_demo_profile(teacher_id) OR is_demo_profile(student_id)))));

-- audit_log -----------------------------------------------------------------

drop policy if exists "audit_log_select_admin" on public.audit_log;
create policy "audit_log_select_admin" on public.audit_log
  as permissive for select to authenticated
  using (is_admin());

-- auth_events ---------------------------------------------------------------

drop policy if exists "Admins can view auth events" on public.auth_events;
create policy "Admins can view auth events" on public.auth_events
  as permissive for select to authenticated
  using (is_admin());

-- auth_rate_limits ----------------------------------------------------------

drop policy if exists "auth_rate_limits_service_only" on public.auth_rate_limits;
create policy "auth_rate_limits_service_only" on public.auth_rate_limits
  as permissive for all to service_role
  using (((auth.jwt() ->> 'role'::text) = 'service_role'::text));

-- fretboard_presets ---------------------------------------------------------

drop policy if exists "fretboard_presets_delete_own" on public.fretboard_presets;
create policy "fretboard_presets_delete_own" on public.fretboard_presets
  as permissive for delete to authenticated
  using ((profile_id = current_profile_id()));

drop policy if exists "fretboard_presets_insert_own" on public.fretboard_presets;
create policy "fretboard_presets_insert_own" on public.fretboard_presets
  as permissive for insert to authenticated
  with check ((profile_id = current_profile_id()));

drop policy if exists "fretboard_presets_select_own" on public.fretboard_presets;
create policy "fretboard_presets_select_own" on public.fretboard_presets
  as permissive for select to authenticated
  using ((profile_id = current_profile_id()));

-- in_app_notifications ------------------------------------------------------

drop policy if exists "in_app_notifications_service_insert" on public.in_app_notifications;
create policy "in_app_notifications_service_insert" on public.in_app_notifications
  as permissive for insert to service_role
  with check (((auth.jwt() ->> 'role'::text) = 'service_role'::text));

-- lessons -------------------------------------------------------------------

drop policy if exists "hide_demo_lessons" on public.lessons;
create policy "hide_demo_lessons" on public.lessons
  as restrictive for select to authenticated
  using ((( SELECT is_development_viewer() AS is_development_viewer) OR (teacher_id = ( SELECT current_profile_id() AS current_profile_id)) OR (student_id = ( SELECT current_profile_id() AS current_profile_id)) OR (NOT (is_demo_profile(teacher_id) OR is_demo_profile(student_id)))));

-- notification_log ----------------------------------------------------------

drop policy if exists "notification_log_service_all" on public.notification_log;
create policy "notification_log_service_all" on public.notification_log
  as permissive for all to service_role
  using (((auth.jwt() ->> 'role'::text) = 'service_role'::text));

-- notification_queue --------------------------------------------------------

drop policy if exists "notification_queue_service_all" on public.notification_queue;
create policy "notification_queue_service_all" on public.notification_queue
  as permissive for all to service_role
  using (((auth.jwt() ->> 'role'::text) = 'service_role'::text));

-- practice_sessions ---------------------------------------------------------

drop policy if exists "hide_demo_practice_sessions" on public.practice_sessions;
create policy "hide_demo_practice_sessions" on public.practice_sessions
  as restrictive for select to authenticated
  using ((( SELECT is_development_viewer() AS is_development_viewer) OR (student_id = ( SELECT current_profile_id() AS current_profile_id)) OR (NOT is_demo_profile(student_id))));

-- profiles ------------------------------------------------------------------

drop policy if exists "hide_demo_profiles" on public.profiles;
create policy "hide_demo_profiles" on public.profiles
  as restrictive for select to authenticated
  using (((NOT COALESCE(is_development, false)) OR ( SELECT is_development_viewer() AS is_development_viewer)));

-- skills --------------------------------------------------------------------

drop policy if exists "Admins and teachers can manage skills" on public.skills;
create policy "Admins and teachers can manage skills" on public.skills
  as permissive for all to authenticated
  using (is_admin_or_teacher());

drop policy if exists "Everyone can view skills" on public.skills;
create policy "Everyone can view skills" on public.skills
  as permissive for select to authenticated
  using (true);

-- spotify_matches -----------------------------------------------------------

drop policy if exists "spotify_matches_delete" on public.spotify_matches;
create policy "spotify_matches_delete" on public.spotify_matches
  as permissive for delete to authenticated
  using (is_admin());

drop policy if exists "spotify_matches_insert" on public.spotify_matches;
create policy "spotify_matches_insert" on public.spotify_matches
  as permissive for insert to authenticated
  with check (is_admin_or_teacher());

drop policy if exists "spotify_matches_select" on public.spotify_matches;
create policy "spotify_matches_select" on public.spotify_matches
  as permissive for select to authenticated
  using (is_admin_or_teacher());

drop policy if exists "spotify_matches_update" on public.spotify_matches;
create policy "spotify_matches_update" on public.spotify_matches
  as permissive for update to authenticated
  using (is_admin_or_teacher());

-- student_repertoire --------------------------------------------------------

drop policy if exists "hide_demo_student_repertoire" on public.student_repertoire;
create policy "hide_demo_student_repertoire" on public.student_repertoire
  as restrictive for select to authenticated
  using ((( SELECT is_development_viewer() AS is_development_viewer) OR (student_id = ( SELECT current_profile_id() AS current_profile_id)) OR (NOT is_demo_profile(student_id))));

-- sync_conflicts ------------------------------------------------------------

drop policy if exists "sync_conflicts_insert_staff" on public.sync_conflicts;
create policy "sync_conflicts_insert_staff" on public.sync_conflicts
  as permissive for insert to authenticated
  with check (is_admin_or_teacher());

-- system_logs ---------------------------------------------------------------

drop policy if exists "system_logs_select_admin" on public.system_logs;
create policy "system_logs_select_admin" on public.system_logs
  as permissive for select to authenticated
  using (is_admin());

-- theoretical_course_access -------------------------------------------------

drop policy if exists "tca_insert" on public.theoretical_course_access;
create policy "tca_insert" on public.theoretical_course_access
  as permissive for insert to authenticated
  with check (is_admin_or_teacher());

drop policy if exists "tca_select_admin" on public.theoretical_course_access;
create policy "tca_select_admin" on public.theoretical_course_access
  as permissive for select to authenticated
  using (is_admin());

-- theoretical_courses -------------------------------------------------------

drop policy if exists "tc_insert" on public.theoretical_courses;
create policy "tc_insert" on public.theoretical_courses
  as permissive for insert to authenticated
  with check (is_admin_or_teacher());

drop policy if exists "tc_select_admin" on public.theoretical_courses;
create policy "tc_select_admin" on public.theoretical_courses
  as permissive for select to authenticated
  using (((deleted_at IS NULL) AND is_admin()));

drop policy if exists "tc_select_teacher" on public.theoretical_courses;
create policy "tc_select_teacher" on public.theoretical_courses
  as permissive for select to authenticated
  using (((deleted_at IS NULL) AND is_teacher()));

-- theoretical_lessons -------------------------------------------------------

drop policy if exists "tl_insert" on public.theoretical_lessons;
create policy "tl_insert" on public.theoretical_lessons
  as permissive for insert to authenticated
  with check (is_admin_or_teacher());

drop policy if exists "tl_select_admin" on public.theoretical_lessons;
create policy "tl_select_admin" on public.theoretical_lessons
  as permissive for select to authenticated
  using (((deleted_at IS NULL) AND is_admin()));

drop policy if exists "tl_select_teacher" on public.theoretical_lessons;
create policy "tl_select_teacher" on public.theoretical_lessons
  as permissive for select to authenticated
  using (((deleted_at IS NULL) AND is_teacher()));

-- user_integrations ---------------------------------------------------------

drop policy if exists "Users can delete their own integrations" on public.user_integrations;
create policy "Users can delete their own integrations" on public.user_integrations
  as permissive for delete to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "Users can insert their own integrations" on public.user_integrations;
create policy "Users can insert their own integrations" on public.user_integrations
  as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

drop policy if exists "Users can update their own integrations" on public.user_integrations;
create policy "Users can update their own integrations" on public.user_integrations
  as permissive for update to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "Users can view their own integrations" on public.user_integrations;
create policy "Users can view their own integrations" on public.user_integrations
  as permissive for select to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "user_integrations_delete" on public.user_integrations;
create policy "user_integrations_delete" on public.user_integrations
  as permissive for delete to authenticated
  using ((user_id = auth.uid()));

drop policy if exists "user_integrations_insert" on public.user_integrations;
create policy "user_integrations_insert" on public.user_integrations
  as permissive for insert to authenticated
  with check ((user_id = auth.uid()));

drop policy if exists "user_integrations_select" on public.user_integrations;
create policy "user_integrations_select" on public.user_integrations
  as permissive for select to authenticated
  using ((user_id = auth.uid()));

drop policy if exists "user_integrations_update" on public.user_integrations;
create policy "user_integrations_update" on public.user_integrations
  as permissive for update to authenticated
  using ((user_id = auth.uid()));

-- webhook_subscriptions -----------------------------------------------------

drop policy if exists "Users can delete their own webhook subscriptions" on public.webhook_subscriptions;
create policy "Users can delete their own webhook subscriptions" on public.webhook_subscriptions
  as permissive for delete to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "Users can insert their own webhook subscriptions" on public.webhook_subscriptions;
create policy "Users can insert their own webhook subscriptions" on public.webhook_subscriptions
  as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

drop policy if exists "Users can update their own webhook subscriptions" on public.webhook_subscriptions;
create policy "Users can update their own webhook subscriptions" on public.webhook_subscriptions
  as permissive for update to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "Users can view their own webhook subscriptions" on public.webhook_subscriptions;
create policy "Users can view their own webhook subscriptions" on public.webhook_subscriptions
  as permissive for select to authenticated
  using ((auth.uid() = user_id));

drop policy if exists "webhook_subscriptions_delete" on public.webhook_subscriptions;
create policy "webhook_subscriptions_delete" on public.webhook_subscriptions
  as permissive for delete to authenticated
  using ((user_id = auth.uid()));

drop policy if exists "webhook_subscriptions_insert" on public.webhook_subscriptions;
create policy "webhook_subscriptions_insert" on public.webhook_subscriptions
  as permissive for insert to authenticated
  with check ((user_id = auth.uid()));

drop policy if exists "webhook_subscriptions_select" on public.webhook_subscriptions;
create policy "webhook_subscriptions_select" on public.webhook_subscriptions
  as permissive for select to authenticated
  using ((user_id = auth.uid()));

drop policy if exists "webhook_subscriptions_update" on public.webhook_subscriptions;
create policy "webhook_subscriptions_update" on public.webhook_subscriptions
  as permissive for update to authenticated
  using ((user_id = auth.uid()));
