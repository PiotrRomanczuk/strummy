-- Migration: search_path in the definition of 13 SECURITY DEFINER functions
-- ============================================================================
-- Date: 2026-12-07. Standard: docs/BACKEND_STANDARDS.md rule 18.
--
-- These functions got `search_path = public, pg_temp` from ALTER FUNCTION
-- (20260730103000, 20261030120000), not from their own definition. A later
-- CREATE OR REPLACE without a SET clause would silently drop the pin, so the
-- definition now carries it. Bodies, arguments, return types and volatility
-- are unchanged: each statement below is pg_get_functiondef() of the function
-- as the migrations on `dev` built it, checked text-for-text against the last
-- migration that created it (before == after on StrummyDevelopment).
--
-- Grants, stated next to each function:
--   * service role only: the maintenance, notification and rate-limit
--     functions (callers: lib/services/notification-queue-processor.ts,
--     notification-monitoring.ts, lib/email/rate-limiter.ts,
--     lib/auth/rate-limiter.ts — all with the admin client) and the ones with
--     no SQL caller today (audit_log_changes, is_notification_enabled: only
--     their definitions exist in the migrations; a future definer caller
--     runs them with its owner's rights).
--   * signed-in users and the service role: has_active_lesson_assignments
--     (lib/api/unified-db.ts, with the caller's session; that call passes
--     `song_uuid` instead of `p_song_id`, a pre-existing mismatch outside
--     this migration).
--
-- Additive: CREATE OR REPLACE keeps existing grants; the revokes and grants
-- below are idempotent. Safe to re-run.
-- ============================================================================


-- audit_log_changes -----------------------------------------------------

CREATE OR REPLACE FUNCTION public.audit_log_changes(p_entity_type audit_entity, p_entity_id uuid, p_action audit_action, p_changes jsonb, p_metadata jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_id uuid;
BEGIN
    INSERT INTO audit_log (entity_type, entity_id, actor_id, action, changes, metadata)
    VALUES (p_entity_type, p_entity_id, public.current_profile_id(), p_action, p_changes, p_metadata)
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

revoke all on function public.audit_log_changes(p_entity_type audit_entity, p_entity_id uuid, p_action audit_action, p_changes jsonb, p_metadata jsonb) from public, anon, authenticated;
grant execute on function public.audit_log_changes(p_entity_type audit_entity, p_entity_id uuid, p_action audit_action, p_changes jsonb, p_metadata jsonb) to service_role;

-- check_auth_rate_limit -------------------------------------------------

CREATE OR REPLACE FUNCTION public.check_auth_rate_limit(p_identifier text, p_operation text, p_window_ms bigint)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COUNT(*)::INTEGER FROM auth_rate_limits
  WHERE identifier = p_identifier AND operation = p_operation
    AND attempted_at > now() - (p_window_ms || ' milliseconds')::interval;
$function$;

revoke all on function public.check_auth_rate_limit(p_identifier text, p_operation text, p_window_ms bigint) from public, anon, authenticated;
grant execute on function public.check_auth_rate_limit(p_identifier text, p_operation text, p_window_ms bigint) to service_role;

-- cleanup_auth_rate_limits ----------------------------------------------

CREATE OR REPLACE FUNCTION public.cleanup_auth_rate_limits()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  DELETE FROM auth_rate_limits WHERE attempted_at < now() - interval '2 hours';
$function$;

revoke all on function public.cleanup_auth_rate_limits() from public, anon, authenticated;
grant execute on function public.cleanup_auth_rate_limits() to service_role;

-- cleanup_old_in_app_notifications --------------------------------------

CREATE OR REPLACE FUNCTION public.cleanup_old_in_app_notifications()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  deleted_count INT;
BEGIN
  DELETE FROM in_app_notifications
  WHERE is_read = true AND expires_at < now();

  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  RAISE NOTICE 'Deleted % old read in-app notifications', deleted_count;
  RETURN deleted_count;
END;
$function$;

revoke all on function public.cleanup_old_in_app_notifications() from public, anon, authenticated;
grant execute on function public.cleanup_old_in_app_notifications() to service_role;

-- get_bounce_stats ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_bounce_stats()
 RETURNS TABLE(notification_type text, bounce_count bigint, total_sent bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    nl.notification_type::text,
    COUNT(*) FILTER (WHERE nl.status = 'bounced') AS bounce_count,
    COUNT(*) AS total_sent
  FROM notification_log nl
  WHERE nl.created_at >= NOW() - INTERVAL '7 days'
  GROUP BY nl.notification_type
  HAVING COUNT(*) FILTER (WHERE nl.status = 'bounced') > 0
  ORDER BY COUNT(*) FILTER (WHERE nl.status = 'bounced') DESC;
END;
$function$;

revoke all on function public.get_bounce_stats() from public, anon, authenticated;
grant execute on function public.get_bounce_stats() to service_role;

-- get_pending_notifications ---------------------------------------------

CREATE OR REPLACE FUNCTION public.get_pending_notifications(batch_size integer DEFAULT 100)
 RETURNS TABLE(id uuid, notification_type notification_type, recipient_profile_id uuid, recipient_email text, template_data jsonb, scheduled_for timestamp with time zone, priority integer, entity_type text, entity_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        nq.id,
        nq.notification_type,
        nq.recipient_profile_id,
        p.email::text,
        nq.template_data,
        nq.scheduled_for,
        nq.priority,
        nq.entity_type,
        nq.entity_id
    FROM notification_queue nq
    JOIN profiles p ON p.id = nq.recipient_profile_id
    WHERE nq.status = 'pending'
      AND nq.scheduled_for <= now()
    ORDER BY nq.priority DESC, nq.scheduled_for ASC
    LIMIT batch_size
    FOR UPDATE SKIP LOCKED;
END;
$function$;

revoke all on function public.get_pending_notifications(batch_size integer) from public, anon, authenticated;
grant execute on function public.get_pending_notifications(batch_size integer) to service_role;

-- get_system_email_count_last_hour --------------------------------------

CREATE OR REPLACE FUNCTION public.get_system_email_count_last_hour()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COUNT(*)::INTEGER FROM notification_log
  WHERE status IN ('sent', 'pending')
    AND created_at > now() - interval '1 hour';
$function$;

revoke all on function public.get_system_email_count_last_hour() from public, anon, authenticated;
grant execute on function public.get_system_email_count_last_hour() to service_role;

-- get_user_email_count_last_hour ----------------------------------------

CREATE OR REPLACE FUNCTION public.get_user_email_count_last_hour(p_user_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COUNT(*)::INTEGER FROM notification_log
  WHERE recipient_profile_id = p_user_id
    AND status IN ('sent', 'pending')
    AND created_at > now() - interval '1 hour';
$function$;

revoke all on function public.get_user_email_count_last_hour(p_user_id uuid) from public, anon, authenticated;
grant execute on function public.get_user_email_count_last_hour(p_user_id uuid) to service_role;

-- has_active_lesson_assignments -----------------------------------------

CREATE OR REPLACE FUNCTION public.has_active_lesson_assignments(p_song_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM lesson_songs ls
        JOIN lessons l ON ls.lesson_id = l.id
        WHERE ls.song_id = p_song_id
        AND l.status IN ('SCHEDULED', 'IN_PROGRESS')
        AND l.deleted_at IS NULL
    );
END;
$function$;

revoke all on function public.has_active_lesson_assignments(p_song_id uuid) from public, anon;
grant execute on function public.has_active_lesson_assignments(p_song_id uuid) to authenticated, service_role;

-- is_notification_enabled -----------------------------------------------

CREATE OR REPLACE FUNCTION public.is_notification_enabled(p_user_id uuid, p_notification_type notification_type)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    preference_enabled BOOLEAN;
BEGIN
    SELECT enabled INTO preference_enabled
    FROM notification_preferences
    WHERE profile_id = p_user_id
      AND notification_type = p_notification_type;

    -- If no preference found, default to enabled
    RETURN COALESCE(preference_enabled, true);
END;
$function$;

revoke all on function public.is_notification_enabled(p_user_id uuid, p_notification_type notification_type) from public, anon, authenticated;
grant execute on function public.is_notification_enabled(p_user_id uuid, p_notification_type notification_type) to service_role;

-- mark_overdue_assignments ----------------------------------------------

CREATE OR REPLACE FUNCTION public.mark_overdue_assignments()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_count INTEGER;
BEGIN
    UPDATE assignments
    SET status = 'overdue'
    WHERE deleted_at IS NULL
    AND status NOT IN ('completed', 'cancelled', 'overdue')
    AND due_date < now();

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;

revoke all on function public.mark_overdue_assignments() from public, anon, authenticated;
grant execute on function public.mark_overdue_assignments() to service_role;

-- refresh_song_engagement -----------------------------------------------

CREATE OR REPLACE FUNCTION public.refresh_song_engagement()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_song_engagement;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_song_popularity;
END;
$function$;

revoke all on function public.refresh_song_engagement() from public, anon, authenticated;
grant execute on function public.refresh_song_engagement() to service_role;

-- soft_delete_song ------------------------------------------------------

CREATE OR REPLACE FUNCTION public.soft_delete_song(p_song_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    song_record RECORD;
    lesson_count INTEGER;
BEGIN
    -- Check if song exists and is not already deleted
    SELECT * INTO song_record FROM songs WHERE id = p_song_id AND deleted_at IS NULL;

    IF NOT FOUND THEN
        RETURN json_build_object('success', false, 'error', 'Song not found or already deleted');
    END IF;

    -- Check for active lesson assignments
    IF has_active_lesson_assignments(p_song_id) THEN
        RETURN json_build_object('success', false, 'error', 'Cannot delete song with active lesson assignments');
    END IF;

    -- Count related records
    SELECT COUNT(*) INTO lesson_count FROM lesson_songs WHERE song_id = p_song_id;

    -- Soft delete the song
    UPDATE songs SET deleted_at = now() WHERE id = p_song_id;

    -- Remove lesson song assignments (hard delete since they're junction records)
    DELETE FROM lesson_songs WHERE song_id = p_song_id;

    RETURN json_build_object(
        'success', true,
        'lesson_assignments_removed', lesson_count
    );
END;
$function$;

revoke all on function public.soft_delete_song(p_song_id uuid) from public, anon, authenticated;
grant execute on function public.soft_delete_song(p_song_id uuid) to service_role;
