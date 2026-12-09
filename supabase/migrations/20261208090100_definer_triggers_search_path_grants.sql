-- Migration: SECURITY DEFINER trigger functions — search_path and EXECUTE grants
-- ============================================================================
-- Date: 2026-12-07. Standard: docs/BACKEND_STANDARDS.md rule 18.
--
-- Part 1: three trigger functions got `search_path = public, pg_temp` from ALTER
-- FUNCTION (20261030120000), not from their own definition. A later CREATE OR
-- REPLACE without a SET clause would silently drop the pin, so the definition
-- now carries it. Bodies, arguments and volatility are unchanged: each
-- statement below is pg_get_functiondef() of the function as the migrations on
-- `dev` built it, checked text-for-text against the last migration that
-- created it (before == after on StrummyDevelopment).
--
-- Part 2: the other 13 SECURITY DEFINER trigger functions already pin
-- search_path in their definition; only their grants change here. The four
-- notification triggers follow in 20261207200200.
--
-- Grants: nobody needs EXECUTE on a trigger function. Postgres checks it only
-- when a trigger is created (migrations run as the owner), never when the
-- trigger fires, and a trigger function cannot be called directly. So EXECUTE
-- is taken from public, anon and authenticated; firing is unaffected
-- (lib/testing/rls/__tests__/definer-triggers-lessons.rls.test.ts).
--
-- Additive: CREATE OR REPLACE keeps existing grants; the revokes below are
-- idempotent. Safe to re-run.
-- ============================================================================


-- initialize_notification_preferences -----------------------------------

CREATE OR REPLACE FUNCTION public.initialize_notification_preferences()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    notification_types TEXT[] := ARRAY[
        'lesson_reminder_24h',
        'lesson_recap',
        'lesson_cancelled',
        'lesson_rescheduled',
        'assignment_created',
        'assignment_due_reminder',
        'assignment_overdue_alert',
        'assignment_completed',
        'song_mastery_achievement',
        'milestone_reached',
        'student_welcome',
        'trial_ending_reminder',
        'teacher_daily_summary',
        'weekly_progress_digest',
        'calendar_conflict_alert',
        'webhook_expiration_notice',
        'admin_error_alert'
    ];
    notification_type_val TEXT;
BEGIN
    -- Create default preferences for all notification types
    FOREACH notification_type_val IN ARRAY notification_types
    LOOP
        INSERT INTO notification_preferences (profile_id, notification_type, enabled)
        VALUES (
            NEW.id,
            notification_type_val::notification_type,
            CASE
                -- Opt-in by default for most notifications
                WHEN notification_type_val IN ('weekly_progress_digest', 'teacher_daily_summary') THEN false
                ELSE true
            END
        )
        ON CONFLICT (profile_id, notification_type) DO NOTHING;
    END LOOP;

    RETURN NEW;
END;
$function$;

revoke all on function public.initialize_notification_preferences() from public, anon, authenticated;

-- set_lesson_numbers ----------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_lesson_numbers()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    next_number INTEGER;
BEGIN
    -- Find the next lesson_teacher_number for this teacher-student pair
    SELECT COALESCE(MAX(lesson_teacher_number), 0) + 1 INTO next_number
    FROM lessons
    WHERE teacher_id = NEW.teacher_id AND student_id = NEW.student_id;

    -- Set the lesson_teacher_number for the new lesson
    NEW.lesson_teacher_number := next_number;

    RETURN NEW;
END;
$function$;

revoke all on function public.set_lesson_numbers() from public, anon, authenticated;

-- track_lesson_changes --------------------------------------------------

CREATE OR REPLACE FUNCTION public.track_lesson_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    change_type_value TEXT;
    previous_data_value JSONB;
    new_data_value JSONB;
BEGIN
    IF TG_OP = 'INSERT' THEN
        change_type_value := 'created';
        previous_data_value := NULL;
        new_data_value := to_jsonb(NEW);

    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status IS DISTINCT FROM NEW.status THEN
            IF NEW.status = 'CANCELLED' THEN change_type_value := 'cancelled';
            ELSIF NEW.status = 'COMPLETED' THEN change_type_value := 'completed';
            ELSE change_type_value := 'status_changed';
            END IF;
        ELSIF OLD.scheduled_at IS DISTINCT FROM NEW.scheduled_at THEN
            change_type_value := 'rescheduled';
        ELSE
            change_type_value := 'updated';
        END IF;
        previous_data_value := to_jsonb(OLD);
        new_data_value := to_jsonb(NEW);

    ELSIF TG_OP = 'DELETE' THEN
        -- AFTER DELETE: the lesson row is already gone so the FK on
        -- lesson_history.lesson_id would fail. Best-effort: log and continue.
        BEGIN
            INSERT INTO lesson_history (lesson_id, changed_by, change_type, previous_data, new_data, changed_at)
            VALUES (OLD.id, COALESCE(public.current_profile_id(), OLD.teacher_id), 'deleted', to_jsonb(OLD), to_jsonb(OLD), now());
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'track_lesson_changes DELETE audit skipped for lesson %: %', OLD.id, SQLERRM;
        END;
        RETURN OLD;
    END IF;

    INSERT INTO lesson_history (lesson_id, changed_by, change_type, previous_data, new_data, changed_at)
    VALUES (NEW.id, COALESCE(public.current_profile_id(), NEW.teacher_id), change_type_value, previous_data_value, new_data_value, now());

    RETURN NEW;
END;
$function$;

revoke all on function public.track_lesson_changes() from public, anon, authenticated;

-- Part 2: grants of the other definer trigger functions -------------------
-- handle_new_user keeps its explicit grant to supabase_auth_admin.

revoke all on function public.fn_aggregate_practice_to_repertoire() from public, anon, authenticated;
revoke all on function public.fn_record_progress_history() from public, anon, authenticated;
revoke all on function public.fn_sync_lesson_song_to_repertoire() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.reverse_song_progress_from_practice() from public, anon, authenticated;
revoke all on function public.set_lesson_number() from public, anon, authenticated;
revoke all on function public.tr_assignment_history_status() from public, anon, authenticated;
revoke all on function public.tr_audit_assignments() from public, anon, authenticated;
revoke all on function public.tr_audit_lessons() from public, anon, authenticated;
revoke all on function public.tr_audit_profiles() from public, anon, authenticated;
revoke all on function public.tr_audit_song_progress() from public, anon, authenticated;
revoke all on function public.tr_notify_student_joined() from public, anon, authenticated;
revoke all on function public.tr_notify_student_welcome() from public, anon, authenticated;
