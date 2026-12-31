-- The starter theory course (OpenProject #4283).
--
-- One shared course that every teacher reads and gives to their own students,
-- while its text stays with its author and the admins. A teacher runs it for
-- the students they teach: gives and takes access, sees progress, opens the
-- next chapter and answers questions. An ordinary course stays with its author.
--
-- Drafts: a teacher reads published courses and chapters, and all of their own.
--
-- Additive and idempotent.

alter table public.theoretical_courses
  add column if not exists is_starter boolean not null default false;

comment on column public.theoretical_courses.is_starter is
  'A shared course every teacher may give to their own students. Set by an admin or the server only.';

-- Policies cannot compare the old row with the new one, so a trigger keeps the
-- mark. Invoker rights on purpose: it has to see the role that sent the statement.
create or replace function public.theoretical_courses_guard_starter()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_was boolean := false;
begin
  if tg_op = 'UPDATE' then
    v_was := old.is_starter;
  end if;
  if new.is_starter is distinct from v_was
     and current_user = 'authenticated'
     and not (select public.is_admin()) then
    raise exception 'only an admin marks a course as the starter course'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.theoretical_courses_guard_starter() from public, anon;

drop trigger if exists tr_theoretical_courses_guard_starter on public.theoretical_courses;
create trigger tr_theoretical_courses_guard_starter
  before insert or update on public.theoretical_courses
  for each row execute function public.theoretical_courses_guard_starter();

-- ---------------------------------------------------------------------------
-- Who runs a course for a student
-- ---------------------------------------------------------------------------

-- An admin, the author of the course, or for a published starter course a
-- teacher who teaches this student now. Definer, so the policies below do not
-- re-enter RLS on courses (20260813163000).
create or replace function public.runs_theory_course_for(p_course_id uuid, p_profile_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select public.is_admin()
    or public.is_theory_course_owner(p_course_id)
    or (
      public.is_teacher()
      and exists (
        select 1
        from public.theoretical_courses c
        where c.id = p_course_id
          and c.is_starter
          and c.is_published
          and c.deleted_at is null
      )
      and public.teacher_teaches_student(public.current_profile_id(), p_profile_id)
    );
$$;

-- The same, asked with a chapter of the course.
create or replace function public.runs_theory_lesson_for(p_lesson_id uuid, p_profile_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1
    from public.theoretical_lessons l
    where l.id = p_lesson_id
      and public.runs_theory_course_for(l.course_id, p_profile_id)
  );
$$;

comment on function public.runs_theory_course_for(uuid, uuid) is
  'Does the caller run this course for this student: an admin, the author, or for a published starter course a teacher who teaches the student now.';
comment on function public.runs_theory_lesson_for(uuid, uuid) is
  'runs_theory_course_for, asked with a chapter of the course.';

revoke execute on function public.runs_theory_course_for(uuid, uuid) from public, anon;
revoke execute on function public.runs_theory_lesson_for(uuid, uuid) from public, anon;
grant execute on function public.runs_theory_course_for(uuid, uuid) to authenticated, service_role;
grant execute on function public.runs_theory_lesson_for(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

drop policy if exists tca_select_teacher on public.theoretical_course_access;
create policy tca_select_teacher on public.theoretical_course_access
  for select to authenticated
  using (public.runs_theory_course_for(course_id, profile_id));

-- A teacher signs a grant with their own name.
drop policy if exists tca_insert on public.theoretical_course_access;
create policy tca_insert on public.theoretical_course_access
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and granted_by = (select public.current_profile_id())
      and public.runs_theory_course_for(course_id, profile_id)
    )
  );

drop policy if exists tca_delete on public.theoretical_course_access;
create policy tca_delete on public.theoretical_course_access
  for delete to authenticated
  using (public.runs_theory_course_for(course_id, profile_id));

drop policy if exists tlp_select on public.theoretical_lesson_progress;
create policy tlp_select on public.theoretical_lesson_progress
  for select to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or (select public.is_admin())
    or public.runs_theory_lesson_for(lesson_id, profile_id)
  );

drop policy if exists tlq_select on public.theoretical_lesson_questions;
create policy tlq_select on public.theoretical_lesson_questions
  for select to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or (select public.is_admin())
    or public.runs_theory_lesson_for(lesson_id, profile_id)
  );

drop policy if exists tc_select_teacher on public.theoretical_courses;
create policy tc_select_teacher on public.theoretical_courses
  for select to authenticated
  using (
    deleted_at is null
    and (select public.is_teacher())
    and (is_published or created_by = (select public.current_profile_id()))
  );

drop policy if exists tl_select_teacher on public.theoretical_lessons;
create policy tl_select_teacher on public.theoretical_lessons
  for select to authenticated
  using (
    deleted_at is null
    and (select public.is_teacher())
    and exists (
      select 1
      from public.theoretical_courses tc
      where tc.id = theoretical_lessons.course_id
        and (
          tc.created_by = (select public.current_profile_id())
          or (tc.is_published and theoretical_lessons.is_published)
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Functions: the check is the new one, the rest of each body is unchanged
-- ---------------------------------------------------------------------------

create or replace function public.theory_unlock_next_lesson(p_course_id uuid, p_profile_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_closed uuid;
begin
  if not public.runs_theory_course_for(p_course_id, p_profile_id) then
    raise exception 'theory_unlock_next_lesson: the caller does not run this course for the student'
      using errcode = '42501';
  end if;
  if not public.theory_course_granted_to(p_course_id, p_profile_id) then
    raise exception 'theory_unlock_next_lesson: the student has no access to this course'
      using errcode = '42501';
  end if;

  v_closed := public.theory_first_closed_lesson(p_course_id, p_profile_id);
  if v_closed is null then
    return null;
  end if;

  insert into public.theoretical_lesson_progress (lesson_id, profile_id, opened_by)
  values (v_closed, p_profile_id, public.current_profile_id())
  on conflict (lesson_id, profile_id) do nothing;
  return v_closed;
end;
$$;

comment on function public.theory_unlock_next_lesson(uuid, uuid) is
  'Whoever runs the course for this student opens the first closed chapter. Returns it, or null when all are open.';

create or replace function public.theory_answer_question(p_question_id uuid, p_answer text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile uuid := public.current_profile_id();
  v_lesson uuid;
  v_student uuid;
  v_had_answer boolean;
  v_answer text := btrim(coalesce(p_answer, ''));
begin
  if v_profile is null then
    raise exception 'theory_answer_question: not signed in' using errcode = '42501';
  end if;

  select q.lesson_id, q.profile_id, q.answer is not null
  into v_lesson, v_student, v_had_answer
  from public.theoretical_lesson_questions q
  where q.id = p_question_id
  for update;

  -- An unknown question and somebody else's question look the same to the caller.
  if v_lesson is null or not public.runs_theory_lesson_for(v_lesson, v_student) then
    raise exception 'theory_answer_question: the caller does not run this course for the student'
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

revoke execute on function public.theory_unlock_next_lesson(uuid, uuid) from public, anon;
revoke all on function public.theory_answer_question(uuid, text) from public, anon;
grant execute on function public.theory_unlock_next_lesson(uuid, uuid) to authenticated, service_role;
grant execute on function public.theory_answer_question(uuid, text) to authenticated, service_role;
