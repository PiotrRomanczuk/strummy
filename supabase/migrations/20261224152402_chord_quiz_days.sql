-- chord_quiz_days: a student's chord quiz activity, one row per day they played.
--
-- Why: the API returns at most 1000 rows, and the quiz pages counted days from
-- the answers themselves. A student with 30 answers a day saw a 60-day streak
-- as 34. Grouped here, a thousand rows are a thousand days.
--
-- A day is a calendar day in Warsaw, the clock the studio and the app run on.
-- A round is saved in one insert, so its answers share one created_at:
-- distinct values count rounds.
--
-- Security invoker on purpose: who may read whose answers is settled by the
-- policies of chord_quiz_attempts (the student, their teacher, an admin).
-- Reads only. Safe to re-run.

create or replace function public.chord_quiz_days(p_student_id uuid)
returns table (day date, answers integer, correct integer, rounds integer)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    (a.created_at at time zone 'Europe/Warsaw')::date,
    count(*)::integer,
    (count(*) filter (where a.is_correct))::integer,
    count(distinct a.created_at)::integer
  from public.chord_quiz_attempts a
  where a.student_id = p_student_id
  group by 1
  order by 1 desc;
$$;

revoke all on function public.chord_quiz_days(uuid) from public, anon;
grant execute on function public.chord_quiz_days(uuid) to authenticated, service_role;

comment on function public.chord_quiz_days(uuid) is
  'Chord quiz activity of one student per Warsaw calendar day, newest first: answers, correct answers, rounds. Runs with the caller''s rights, so the policies of chord_quiz_attempts decide who sees it.';
