-- The practice log's header counts every session and sums every minute of one student (OpenProject #2897). The app
-- read only the latest 50 rows and summed those, so a student with more sessions saw too little. One aggregate
-- instead: PostgREST's own aggregates are off on our stacks, and a full read would hit `max_rows`.
--
-- SECURITY INVOKER: the practice_sessions policies stay the boundary. A student counts their own sessions, a teacher
-- those of their own students, a parent those of their child; anyone else gets zero, not an error. Additive: a new
-- function, nothing existing is touched.

create or replace function public.practice_session_totals(p_student_id uuid)
returns table (session_count integer, total_minutes integer)
language sql
stable
security invoker
set search_path = public
as $$
  select count(*)::integer, coalesce(sum(duration_minutes), 0)::integer
  from public.practice_sessions
  where student_id = p_student_id;
$$;

comment on function public.practice_session_totals(uuid) is
  'Number of practice sessions and their minutes for one student, under the caller''s RLS (#2897).';

revoke all on function public.practice_session_totals(uuid) from public, anon;
grant execute on function public.practice_session_totals(uuid) to authenticated, service_role;
