-- theory_ask_question: the limit of five waiting questions holds for parallel calls.
--
-- Why: the function counted the waiting questions and then inserted, with no
-- lock in between, so requests sent at the same moment could pass the count
-- together and exceed the limit. Only the advisory lock is new; the rest is the
-- body from 20261221140100_theory_lesson_questions.sql.
--
-- Idempotent.

create or replace function public.theory_ask_question(p_lesson_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile uuid := public.current_profile_id();
  v_course uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if v_profile is null then
    raise exception 'theory_ask_question: not signed in' using errcode = '42501';
  end if;

  select l.course_id into v_course
  from public.theoretical_lessons l
  where l.id = p_lesson_id and l.deleted_at is null and l.is_published;

  if v_course is null
    or not public.theory_course_granted_to(v_course, v_profile)
    or not public.theory_lesson_open_for(p_lesson_id, v_profile) then
    raise exception 'theory_ask_question: chapter is not open for the caller'
      using errcode = '42501';
  end if;

  if char_length(v_body) not between 1 and 2000 then
    raise exception 'theory_ask_question: question must be 1 to 2000 characters'
      using errcode = '22023';
  end if;

  -- Two requests at once would both count four and both insert: the same
  -- student's questions under the same chapter go one after another.
  perform pg_advisory_xact_lock(
    hashtext('theory_ask_question:' || v_profile::text || ':' || p_lesson_id::text)
  );

  if (
    select count(*)
    from public.theoretical_lesson_questions q
    where q.lesson_id = p_lesson_id and q.profile_id = v_profile and q.answer is null
  ) >= 5 then
    raise exception 'theory_ask_question: too many questions waiting for an answer'
      using errcode = 'TQ429';
  end if;

  insert into public.theoretical_lesson_questions (lesson_id, profile_id, body)
  values (p_lesson_id, v_profile, v_body)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.theory_ask_question(uuid, text) from public, anon;
grant execute on function public.theory_ask_question(uuid, text) to authenticated, service_role;
