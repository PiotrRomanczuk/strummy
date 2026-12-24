-- A song first brought to a lesson beyond "to learn": its dates and its history.
--
-- fn_sync_lesson_song_to_repertoire created the missing student_repertoire row
-- with the lesson song's own stage. The forward step below then saw no change,
-- so a song that entered as 'started' or later got no started_at, no
-- mastered_at and no song_status_history row, and was left out of what is
-- counted by those dates (songs mastered this week).
--
-- The row is now created at 'to_learn' and the same forward step moves it on:
-- the dates are set and fn_record_progress_history writes the change. Only that
-- one value differs from 20261019120000; rows that exist already are untouched.
--
-- Additive: create or replace of an existing trigger function. The revoke
-- restates 20261208090100. Works with the code running before it; safe to re-run.

create or replace function public.fn_sync_lesson_song_to_repertoire()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_student_id     uuid;
    v_repertoire_id  uuid;
    v_current_status song_progress_status;
    -- The repertoire has no 'slow_tempo': it is still 'started' there.
    v_status_text    text := case NEW.status::text when 'slow_tempo' then 'started' else NEW.status::text end;
    v_new_status     song_progress_status := v_status_text::song_progress_status;
    -- array_position is 1-indexed: to_learn=1, started=2, ..., mastered=5
    v_status_order   text[] := array['to_learn','started','remembered','with_author','mastered'];
    v_new_idx        int;
    v_cur_idx        int;
begin
    -- Look up the student from the parent lesson
    select student_id into v_student_id
    from lessons
    where id = NEW.lesson_id;

    -- Nothing to sync if lesson has no student (shouldn't happen, but be safe)
    if v_student_id is null then
        return NEW;
    end if;

    -- Ensure a student_repertoire entry exists for this student+song pair. It
    -- starts at 'to_learn'; the forward step below moves it to the lesson's stage.
    insert into student_repertoire (student_id, song_id, current_status)
    values (v_student_id, NEW.song_id, 'to_learn')
    on conflict (student_id, song_id) do nothing;

    -- Fetch the entry (either the one we just created or the pre-existing one)
    select id, current_status
    into v_repertoire_id, v_current_status
    from student_repertoire
    where student_id = v_student_id and song_id = NEW.song_id;

    -- Link lesson_songs.repertoire_id if not already set
    if NEW.repertoire_id is null then
        NEW.repertoire_id := v_repertoire_id;
    end if;

    -- Forward-only status cascade
    v_new_idx := array_position(v_status_order, v_status_text);
    v_cur_idx := array_position(v_status_order, v_current_status::text);

    if v_new_idx > v_cur_idx then
        update student_repertoire
        set
            current_status = v_new_status,
            -- Set started_at the first time the student moves past 'to_learn'
            started_at = case
                when v_cur_idx = 1 and started_at is null then now()
                else started_at
            end,
            -- Set mastered_at the first time 'mastered' is reached
            mastered_at = case
                when v_new_idx = 5 and mastered_at is null then now()
                else mastered_at
            end
        where id = v_repertoire_id;
    end if;

    return NEW;
end;
$function$;

revoke all on function public.fn_sync_lesson_song_to_repertoire() from public, anon, authenticated;
