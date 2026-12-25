-- "Lesson cancelled" and "lesson moved" in the app: Warsaw time, for lessons
-- still ahead, to the student and to their parent.
--
-- Why: tr_notify_lesson_cancelled and tr_notify_lesson_rescheduled (last defined
-- in 20261208090200) formatted scheduled_at in the session's time zone. The
-- database runs in UTC, so a lesson moved to 16:00 in Warsaw was announced as
-- "Wednesday, January   13, 2027 at 03:00 PM": one hour early in winter, two in
-- summer, padded with blanks.
--
-- Now:
--   1. The time is Warsaw time, where lessons are given, always written
--      "Wednesday, January 13, 2027 at 16:00". The app translates a notice by
--      reading this text. Rows written before this file always say AM or PM, in
--      UTC, so the 24-hour clock also tells the two apart.
--   2. A change is announced only while the lesson is still ahead and not
--      deleted: "moved" when it is SCHEDULED for a time to come, "cancelled"
--      when the time the student knew has not passed. Correcting the hour of a
--      completed lesson, or recording that a past one was not held
--      (confirmLessonAttendance), is the teacher's record keeping.
--   3. A lesson moved and cancelled in one save is announced with its old time,
--      the only one the student knows.
--   4. The parent linked to the student (profiles.parent_id, flagged is_parent)
--      gets the same notice, with the child's name and a link to the family
--      page (owner decision 2026-12-24). Same link and same words as the copies
--      the app sends: lib/services/notification-guardian.ts.
--   5. Nobody gets one whose account is deactivated or deleted, or who switched
--      that type off in the settings; the parent gets none about a child whose
--      account is closed.
--
-- In-app only, no email, as before. Titles, icons, priorities, security definer,
-- search_path and the revokes are as they were. Create or replace only: nothing
-- dropped, no row touched, no signature changed (database.types.ts is
-- unaffected). Safe to re-run.

CREATE OR REPLACE FUNCTION public.tr_notify_lesson_cancelled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    -- The time the student knows, also when the same save moved the lesson
    v_local TIMESTAMP := OLD.scheduled_at AT TIME ZONE 'Europe/Warsaw';
BEGIN
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'CANCELLED'
       AND NEW.deleted_at IS NULL
       AND OLD.scheduled_at > now() THEN

        -- r: the student (s) and the student's parent
        INSERT INTO in_app_notifications (
            profile_id, notification_type, title, body, icon, variant,
            action_url, action_label, entity_type, entity_id, priority
        )
        SELECT
            r.id,
            'lesson_cancelled',
            'Lesson Cancelled',
            format('%s lesson on %s at %s has been cancelled',
                   CASE WHEN r.id = s.id THEN 'Your'
                        ELSE COALESCE(NULLIF(btrim(s.full_name), ''), 'Your child') || '''s' END,
                   to_char(v_local, 'FMDay, FMMonth FMDD, YYYY'),
                   to_char(v_local, 'HH24:MI')),
            '❌',
            'warning',
            CASE WHEN r.id = s.id THEN '/dashboard/lessons' ELSE '/dashboard' END,
            'View Details',
            'lesson',
            NEW.id::text,
            9
        FROM profiles s
        JOIN profiles r ON r.id IN (s.id, s.parent_id)
        WHERE s.id = NEW.student_id
          AND (r.id = s.id OR r.is_parent)
          AND s.is_active AND s.deleted_at IS NULL
          AND r.is_active AND r.deleted_at IS NULL
          AND is_notification_enabled(r.id, 'lesson_cancelled');
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_lesson_cancelled() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tr_notify_lesson_rescheduled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_local TIMESTAMP := NEW.scheduled_at AT TIME ZONE 'Europe/Warsaw';
BEGIN
    IF OLD.scheduled_at IS DISTINCT FROM NEW.scheduled_at
       AND NEW.status = 'SCHEDULED'
       AND NEW.deleted_at IS NULL
       AND NEW.scheduled_at > now() THEN

        -- r: the student (s) and the student's parent
        INSERT INTO in_app_notifications (
            profile_id, notification_type, title, body, icon, variant,
            action_url, action_label, entity_type, entity_id, priority
        )
        SELECT
            r.id,
            'lesson_rescheduled',
            'Lesson Rescheduled',
            format('%s lesson has been moved to %s at %s',
                   CASE WHEN r.id = s.id THEN 'Your'
                        ELSE COALESCE(NULLIF(btrim(s.full_name), ''), 'Your child') || '''s' END,
                   to_char(v_local, 'FMDay, FMMonth FMDD, YYYY'),
                   to_char(v_local, 'HH24:MI')),
            '🔄',
            'info',
            CASE WHEN r.id = s.id THEN '/dashboard/lessons' ELSE '/dashboard' END,
            'View New Time',
            'lesson',
            NEW.id::text,
            7
        FROM profiles s
        JOIN profiles r ON r.id IN (s.id, s.parent_id)
        WHERE s.id = NEW.student_id
          AND (r.id = s.id OR r.is_parent)
          AND s.is_active AND s.deleted_at IS NULL
          AND r.is_active AND r.deleted_at IS NULL
          AND is_notification_enabled(r.id, 'lesson_rescheduled');
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_lesson_rescheduled() from public, anon, authenticated;
