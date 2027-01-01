-- "Song mastered" in the app follows the student's own switch.
--
-- tr_notify_song_mastery (last defined in 20261223110000) wrote its row without
-- asking the settings. It now tells the student only when their account is open
-- and song_mastery_achievement is switched on (no row counts as on), the same
-- rule as the lesson notices of 20261224153910.
--
-- In-app only, as before. Text, icon, link, priority, security definer,
-- search_path and the revoke are unchanged. Create or replace only: nothing
-- dropped, no row touched, no signature changed. Safe to re-run.

CREATE OR REPLACE FUNCTION public.tr_notify_song_mastery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_student_id UUID;
    v_song_title TEXT;
    v_song_author TEXT;
    v_total_mastered INT;
BEGIN
    -- Only proceed if status changed to 'mastered'
    IF OLD.status IS DISTINCT FROM NEW.status AND NEW.status = 'mastered' THEN

        -- The student of the lesson, if they are to be told
        SELECT s.id INTO v_student_id
        FROM lessons l
        JOIN profiles s ON s.id = l.student_id
        WHERE l.id = NEW.lesson_id
          AND s.is_active AND s.deleted_at IS NULL
          AND is_notification_enabled(s.id, 'song_mastery_achievement');

        IF v_student_id IS NULL THEN
            RETURN NEW;
        END IF;

        -- Get song details
        SELECT title, author INTO v_song_title, v_song_author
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
            profile_id, notification_type, title, body, icon, variant,
            action_url, action_label, entity_type, entity_id, priority
        ) VALUES (
            v_student_id,
            'song_mastery_achievement',
            'Song Mastered!',
            format('You mastered "%s" by %s! 🎉 Total songs mastered: %s',
                   COALESCE(v_song_title, 'Unknown Song'),
                   COALESCE(v_song_author, 'Unknown Artist'),
                   v_total_mastered),
            '🎸',
            'success',
            '/dashboard/songs',
            'View Progress',
            'song_progress',
            NEW.id::text,
            6
        );
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_song_mastery() from public, anon, authenticated;
