-- theoretical_lesson_questions: a student's question under a theory chapter and
-- the teacher's answer to it.
--
-- Why: a student reading a chapter had no way to ask about it. One row is one
-- question with at most one answer. Only two people see it: the student who
-- asked and the author of the course (admins too).
--
-- Nobody writes the table directly (ADR-0001). The student asks through
-- theory_ask_question(), which checks that the course is granted and the
-- chapter is open; the course author answers through theory_answer_question().
--
-- Additive and idempotent.

create table if not exists public.theoretical_lesson_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.theoretical_lessons (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  answer text,
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ck_theoretical_lesson_questions_body
    check (char_length(btrim(body)) between 1 and 2000),
  constraint ck_theoretical_lesson_questions_answer
    check (answer is null or char_length(btrim(answer)) between 1 and 4000),
  constraint ck_theoretical_lesson_questions_answered
    check ((answer is null) = (answered_at is null))
);

comment on table public.theoretical_lesson_questions is
  'A student''s question under a theory chapter with the course author''s answer. Written only by theory_ask_question / theory_answer_question.';

create index if not exists ix_theoretical_lesson_questions_lesson
  on public.theoretical_lesson_questions (lesson_id);
create index if not exists ix_theoretical_lesson_questions_profile
  on public.theoretical_lesson_questions (profile_id);
create index if not exists ix_theoretical_lesson_questions_answered_by
  on public.theoretical_lesson_questions (answered_by)
  where answered_by is not null;

drop trigger if exists tr_theoretical_lesson_questions_updated_at
  on public.theoretical_lesson_questions;
create trigger tr_theoretical_lesson_questions_updated_at
  before update on public.theoretical_lesson_questions
  for each row execute function public.set_updated_at();

alter table public.theoretical_lesson_questions enable row level security;
revoke all on public.theoretical_lesson_questions from public, anon, authenticated;
grant select on public.theoretical_lesson_questions to authenticated;
grant select, insert, update, delete on public.theoretical_lesson_questions to service_role;

-- Read: the student their own questions, the course author the questions under
-- their chapters, admins all. No write policy: writes go through the functions.
drop policy if exists tlq_select on public.theoretical_lesson_questions;
create policy tlq_select on public.theoretical_lesson_questions
  for select
  to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or (select public.is_admin())
    or public.is_theory_lesson_course_owner(lesson_id)
  );

-- The caller asks a question under a chapter that is open for them. At most
-- five of their questions under one chapter may wait for an answer at a time
-- (SQLSTATE TQ429), so the form cannot be used to flood the teacher.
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

-- The course author (or an admin) answers a question, or corrects the answer.
-- Returns true when this is the first answer, so the caller notifies the
-- student once and not on every correction.
create or replace function public.theory_answer_question(p_question_id uuid, p_answer text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile uuid := public.current_profile_id();
  v_lesson uuid;
  v_had_answer boolean;
  v_answer text := btrim(coalesce(p_answer, ''));
begin
  if v_profile is null then
    raise exception 'theory_answer_question: not signed in' using errcode = '42501';
  end if;

  select q.lesson_id, q.answer is not null into v_lesson, v_had_answer
  from public.theoretical_lesson_questions q
  where q.id = p_question_id
  for update;

  -- An unknown question and somebody else's question look the same to the caller.
  if v_lesson is null
    or not (public.is_admin() or public.is_theory_lesson_course_owner(v_lesson)) then
    raise exception 'theory_answer_question: not the author of this course'
      using errcode = '42501';
  end if;

  if char_length(v_answer) not between 1 and 4000 then
    raise exception 'theory_answer_question: answer must be 1 to 4000 characters'
      using errcode = '22023';
  end if;

  update public.theoretical_lesson_questions
  set answer = v_answer,
      answered_by = v_profile,
      answered_at = coalesce(answered_at, now())
  where id = p_question_id;

  return not v_had_answer;
end;
$$;

revoke all on function public.theory_ask_question(uuid, text) from public, anon;
revoke all on function public.theory_answer_question(uuid, text) from public, anon;
grant execute on function public.theory_ask_question(uuid, text) to authenticated, service_role;
grant execute on function public.theory_answer_question(uuid, text) to authenticated, service_role;
