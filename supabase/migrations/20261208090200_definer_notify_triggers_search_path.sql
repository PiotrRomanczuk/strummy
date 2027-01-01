-- Migration: search_path in the definition of the 4 lesson and song notification trigger functions
-- ============================================================================
-- Date: 2026-12-07. Standard: docs/BACKEND_STANDARDS.md rule 18.
--
-- These trigger functions got `search_path = public, pg_temp` from ALTER
-- FUNCTION (20261030120000), not from their own definition. A later CREATE OR
-- REPLACE without a SET clause would silently drop the pin, so the definition
-- now carries it. Bodies, arguments and volatility are unchanged: each
-- statement below is pg_get_functiondef() of the function as the migrations on
-- `dev` built it, checked text-for-text against the last migration that
-- created it (before == after on StrummyDevelopment).
--
-- Grants: nobody needs EXECUTE on a trigger function. Postgres checks it only
-- when a trigger is created (migrations run as the owner), never when the
-- trigger fires, and a trigger function cannot be called directly. So EXECUTE
-- is taken from public, anon and authenticated; firing is unaffected
-- (lib/testing/rls/__tests__/definer-triggers-notify.rls.test.ts).
--
-- Additive: CREATE OR REPLACE keeps existing grants; the revokes below are
-- idempotent. Safe to re-run.
-- ============================================================================


-- tr_notify_lesson_cancelled --------------------------------------------

CREATE OR REPLACE FUNCTION public.tr_notify_lesson_cancelled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_student_name TEXT;
    v_lesson_date TEXT;
    v_lesson_time TEXT;
BEGIN
    -- Only proceed if status changed to CANCELLED
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'CANCELLED' THEN
        -- Get student name
        SELECT full_name INTO v_student_name
        FROM profiles
        WHERE id = NEW.student_id;

        -- Format date and time
        v_lesson_date := to_char(NEW.scheduled_at, 'Day, Month DD, YYYY');
        v_lesson_time := to_char(NEW.scheduled_at, 'HH:MI AM');

        -- Create in-app notification (in-app only, no email)
        INSERT INTO in_app_notifications (
            profile_id,
            notification_type,
            title,
            body,
            icon,
            variant,
            action_url,
            action_label,
            entity_type,
            entity_id,
            priority
        ) VALUES (
            NEW.student_id,
            'lesson_cancelled',
            'Lesson Cancelled',
            format('Your lesson on %s at %s has been cancelled', v_lesson_date, v_lesson_time),
            '❌',
            'warning',
            '/dashboard/lessons',
            'View Details',
            'lesson',
            NEW.id::text,
            9
        );

        RAISE NOTICE 'Created in-app notification: lesson cancelled for student %', NEW.student_id;
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_lesson_cancelled() from public, anon, authenticated;

-- tr_notify_lesson_completed --------------------------------------------

CREATE OR REPLACE FUNCTION public.tr_notify_lesson_completed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_student_name TEXT;
    v_teacher_name TEXT;
    v_lesson_date TEXT;
    v_lesson_title TEXT;
    v_songs JSONB;
    v_template_data JSONB;
BEGIN
    -- Only proceed if status changed to COMPLETED
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'COMPLETED' THEN

        -- Get student and teacher names
        SELECT full_name INTO v_student_name
        FROM profiles
        WHERE id = NEW.student_id;

        SELECT full_name INTO v_teacher_name
        FROM profiles
        WHERE id = NEW.teacher_id;

        -- Format date
        v_lesson_date := to_char(NEW.scheduled_at, 'Month DD, YYYY');
        v_lesson_title := COALESCE(NEW.title, 'Guitar Lesson');

        -- Get songs worked on in this lesson (use s.author, not s.artist)
        SELECT jsonb_agg(
            jsonb_build_object(
                'title', s.title,
                'artist', s.author,
                'status', ls.status
            )
        ) INTO v_songs
        FROM lesson_songs ls
        JOIN songs s ON s.id = ls.song_id
        WHERE ls.lesson_id = NEW.id;

        -- Build template data (key is 'songs', not 'songsWorkedOn')
        v_template_data := jsonb_build_object(
            'studentName', COALESCE(v_student_name, 'Student'),
            'teacherName', COALESCE(v_teacher_name, 'Your Teacher'),
            'lessonDate', v_lesson_date,
            'lessonTitle', v_lesson_title,
            'songs', COALESCE(v_songs, '[]'::jsonb),
            'notes', COALESCE(NEW.notes, ''),
            'nextLessonDate', NULL
        );

        -- Queue notification for student
        -- Schedule for 30 minutes after completion (was 1 hour)
        INSERT INTO notification_queue (
            notification_type,
            recipient_profile_id,
            template_data,
            scheduled_for,
            priority,
            entity_type,
            entity_id
        ) VALUES (
            'lesson_recap',
            NEW.student_id,
            v_template_data,
            now() + interval '30 minutes',
            5, -- Normal priority
            'lesson',
            NEW.id
        );

        RAISE NOTICE 'Queued lesson recap notification (30min delay) for student %', NEW.student_id;
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_lesson_completed() from public, anon, authenticated;

-- tr_notify_lesson_rescheduled ------------------------------------------

CREATE OR REPLACE FUNCTION public.tr_notify_lesson_rescheduled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_student_name TEXT;
    v_new_date TEXT;
    v_new_time TEXT;
BEGIN
    -- Only proceed if scheduled_at changed (and not a cancellation)
    IF OLD.scheduled_at IS DISTINCT FROM NEW.scheduled_at
       AND NEW.status != 'CANCELLED' THEN

        -- Get student name
        SELECT full_name INTO v_student_name
        FROM profiles
        WHERE id = NEW.student_id;

        -- Format new date/time
        v_new_date := to_char(NEW.scheduled_at, 'Day, Month DD, YYYY');
        v_new_time := to_char(NEW.scheduled_at, 'HH:MI AM');

        -- Create in-app notification (in-app only, no email)
        INSERT INTO in_app_notifications (
            profile_id,
            notification_type,
            title,
            body,
            icon,
            variant,
            action_url,
            action_label,
            entity_type,
            entity_id,
            priority
        ) VALUES (
            NEW.student_id,
            'lesson_rescheduled',
            'Lesson Rescheduled',
            format('Your lesson has been moved to %s at %s', v_new_date, v_new_time),
            '🔄',
            'info',
            '/dashboard/lessons',
            'View New Time',
            'lesson',
            NEW.id::text,
            7
        );

        RAISE NOTICE 'Created in-app notification: lesson rescheduled for student %', NEW.student_id;
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_lesson_rescheduled() from public, anon, authenticated;

-- tr_notify_song_mastery ------------------------------------------------

CREATE OR REPLACE FUNCTION public.tr_notify_song_mastery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_student_id UUID;
    v_student_name TEXT;
    v_song_title TEXT;
    v_song_artist TEXT;
    v_total_mastered INT;
BEGIN
    -- Only proceed if status changed to 'mastered'
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'mastered' THEN

        -- Get student ID from lesson
        SELECT student_id INTO v_student_id
        FROM lessons
        WHERE id = NEW.lesson_id;

        -- Get student name
        SELECT full_name INTO v_student_name
        FROM profiles
        WHERE id = v_student_id;

        -- Get song details
        SELECT title, artist INTO v_song_title, v_song_artist
        FROM songs
        WHERE id = NEW.song_id;

        -- Count total mastered songs for this student
        SELECT COUNT(DISTINCT ls.song_id) INTO v_total_mastered
        FROM lesson_songs ls
        JOIN lessons l ON l.id = ls.lesson_id
        WHERE l.student_id = v_student_id
          AND ls.status = 'mastered';

        -- Create in-app notification (in-app only, no email)
        INSERT INTO in_app_notifications (
            profile_id,
            notification_type,
            title,
            body,
            icon,
            variant,
            action_url,
            action_label,
            entity_type,
            entity_id,
            priority
        ) VALUES (
            v_student_id,
            'song_mastery_achievement',
            'Song Mastered!',
            format('You mastered "%s" by %s! 🎉 Total songs mastered: %s',
                   COALESCE(v_song_title, 'Unknown Song'),
                   COALESCE(v_song_artist, 'Unknown Artist'),
                   v_total_mastered),
            '🎸',
            'success',
            '/dashboard/songs',
            'View Progress',
            'song_progress',
            NEW.id::text,
            6
        );

        RAISE NOTICE 'Created in-app notification: song mastery for student %', v_student_id;
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_song_mastery() from public, anon, authenticated;
