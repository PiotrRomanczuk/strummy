-- tr_notify_song_mastery: read songs.author, not songs.artist.
--
-- The trigger (AFTER UPDATE ON lesson_songs, baseline) selected `title, artist`
-- from songs. The column is `author`; `artist` does not exist. plpgsql checks
-- column names only when the statement runs, so the function was created and
-- re-created without complaint (20260731143000, 20261208090200) and failed with
-- 42703 on the first lesson song set to 'mastered' — which rolled the status
-- change back as well.
--
-- The column changes, and the lookup of the student's name goes: its result
-- was never used. search_path, SECURITY DEFINER and the revoke are
-- restated as 20261208090200 left them, so a replay ends in the same state.
-- Additive: create or replace of an existing function, nothing dropped.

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

        -- Get student ID from lesson
        SELECT student_id INTO v_student_id
        FROM lessons
        WHERE id = NEW.lesson_id;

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

        RAISE NOTICE 'Created in-app notification: song mastery for student %', v_student_id;
    END IF;

    RETURN NEW;
END;
$function$;

revoke all on function public.tr_notify_song_mastery() from public, anon, authenticated;
