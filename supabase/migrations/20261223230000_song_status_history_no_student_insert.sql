-- Song status history is written by the trigger on student_repertoire
-- (fn_record_progress_history, security definer) and by nobody else
-- (owner decision 2026-12-23): a student reads their own history, a teacher
-- their students'. The student INSERT policy let a student write any status
-- change in their own name; 20261127140000 already described the table as
-- "trigger only".

drop policy if exists "Students can insert their own song status changes" on public.song_status_history;

revoke insert, update, delete on public.song_status_history from anon;
