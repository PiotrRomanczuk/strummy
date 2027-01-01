-- theoretical_lesson_progress: which chapters of a theory course a student has
-- open and which they have finished.
--
-- Why: chapters of a course unlock in order. The database remembers, per
-- student, the chapters that are open and the ones that are finished — not "the
-- number they are on" — so a teacher can add or reorder chapters of a course a
-- student is taking and nothing closes for that student.
--
-- A published chapter is open for a student when any of these holds:
--   1. it has a progress row (opened by finishing the one before, or by the
--      teacher ahead of the order);
--   2. a chapter later in the course has a progress row (so a chapter added or
--      moved before the student's position is open, never a new lock);
--   3. it is the first published chapter of the course.
-- Finishing a chapter opens the first closed one, once no opened chapter is
-- left unfinished.
--
-- Students never write this table: they call the SECURITY DEFINER functions
-- below (ADR-0001). The student read policy of theoretical_lessons now also
-- requires the chapter to be open, so a locked chapter's text is not readable
-- through the API; its title comes from theory_course_outline().
--
-- Existing students keep what they could read: every published chapter of a
-- course they already had access to is opened by the backfill at the end.
--
-- Additive and idempotent.

create table if not exists public.theoretical_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.theoretical_lessons (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  opened_at timestamptz not null default now(),
  -- The teacher who opened it ahead of the order; null when the order opened it.
  opened_by uuid references public.profiles (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_theoretical_lesson_progress unique (lesson_id, profile_id)
);

comment on table public.theoretical_lesson_progress is
  'One row per student and opened theory chapter; completed_at marks it finished. Written only by the theory_* functions.';

create index if not exists ix_theoretical_lesson_progress_profile
  on public.theoretical_lesson_progress (profile_id);
create index if not exists ix_theoretical_lesson_progress_opened_by
  on public.theoretical_lesson_progress (opened_by)
  where opened_by is not null;

drop trigger if exists tr_theoretical_lesson_progress_updated_at
  on public.theoretical_lesson_progress;
create trigger tr_theoretical_lesson_progress_updated_at
  before update on public.theoretical_lesson_progress
  for each row execute function public.set_updated_at();

alter table public.theoretical_lesson_progress enable row level security;
revoke all on public.theoretical_lesson_progress from public, anon, authenticated;
grant select on public.theoretical_lesson_progress to authenticated;
grant select, insert, update, delete on public.theoretical_lesson_progress to service_role;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Is the caller the author of the course this chapter belongs to? Definer, so
-- the progress policy does not re-enter RLS on lessons and courses.
create or replace function public.is_theory_lesson_course_owner(p_lesson_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1
    from public.theoretical_lessons l
    join public.theoretical_courses c on c.id = l.course_id
    where l.id = p_lesson_id
      and c.created_by = public.current_profile_id()
  );
$$;

-- The open rule (see the header). Internal: takes any profile, so it is not
-- granted to API roles; the definer functions below call it.
create or replace function public.theory_lesson_open_for(p_lesson_id uuid, p_profile_id uuid)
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
      and l.deleted_at is null
      and l.is_published
      and (
        exists (
          select 1
          from public.theoretical_lesson_progress p
          where p.lesson_id = l.id and p.profile_id = p_profile_id
        )
        or exists (
          select 1
          from public.theoretical_lesson_progress p
          join public.theoretical_lessons later on later.id = p.lesson_id
          where p.profile_id = p_profile_id
            and later.course_id = l.course_id
            and later.deleted_at is null
            and later.sort_order > l.sort_order
        )
        or not exists (
          select 1
          from public.theoretical_lessons earlier
          where earlier.course_id = l.course_id
            and earlier.deleted_at is null
            and earlier.is_published
            and earlier.sort_order < l.sort_order
        )
      )
  );
$$;

-- The same rule for the caller only; used by the lessons read policy.
create or replace function public.theory_lesson_is_open(p_lesson_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select public.theory_lesson_open_for(p_lesson_id, public.current_profile_id());
$$;

-- Does this profile have a granted, published, live course?
create or replace function public.theory_course_granted_to(p_course_id uuid, p_profile_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select exists (
    select 1
    from public.theoretical_course_access a
    join public.theoretical_courses c on c.id = a.course_id
    where a.course_id = p_course_id
      and a.profile_id = p_profile_id
      and c.deleted_at is null
      and c.is_published
  );
$$;

-- First published chapter of the course that is still closed for the profile.
create or replace function public.theory_first_closed_lesson(p_course_id uuid, p_profile_id uuid)
returns uuid
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select l.id
  from public.theoretical_lessons l
  where l.course_id = p_course_id
    and l.deleted_at is null
    and l.is_published
    and not public.theory_lesson_open_for(l.id, p_profile_id)
  order by l.sort_order
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Student: outline, finish, undo
-- ---------------------------------------------------------------------------

-- Every published chapter of a course granted to the caller, with its state.
-- This is how a student sees the title of a chapter that is still locked.
create or replace function public.theory_course_outline(p_course_id uuid)
returns table (
  lesson_id uuid,
  title text,
  excerpt text,
  sort_order integer,
  is_open boolean,
  has_row boolean,
  completed_at timestamptz
)
language sql
security definer
set search_path = public, pg_temp
stable
as $$
  select
    l.id,
    l.title::text,
    l.excerpt::text,
    l.sort_order,
    public.theory_lesson_open_for(l.id, public.current_profile_id()),
    p.id is not null,
    p.completed_at
  from public.theoretical_lessons l
  left join public.theoretical_lesson_progress p
    on p.lesson_id = l.id and p.profile_id = public.current_profile_id()
  where l.course_id = p_course_id
    and l.deleted_at is null
    and l.is_published
    and public.theory_course_granted_to(p_course_id, public.current_profile_id())
  order by l.sort_order;
$$;

-- The caller finishes an open chapter. Returns the chapter that follows it in
-- the course when that one is open, else null.
create or replace function public.theory_complete_lesson(p_lesson_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile uuid := public.current_profile_id();
  v_course uuid;
  v_order integer;
  v_next uuid;
  v_closed uuid;
begin
  if v_profile is null then
    raise exception 'theory_complete_lesson: not signed in' using errcode = '42501';
  end if;

  select l.course_id, l.sort_order into v_course, v_order
  from public.theoretical_lessons l
  where l.id = p_lesson_id and l.deleted_at is null and l.is_published;

  if v_course is null
    or not public.theory_course_granted_to(v_course, v_profile)
    or not public.theory_lesson_open_for(p_lesson_id, v_profile) then
    raise exception 'theory_complete_lesson: chapter is not open for the caller'
      using errcode = '42501';
  end if;

  insert into public.theoretical_lesson_progress as p (lesson_id, profile_id, completed_at)
  values (p_lesson_id, v_profile, now())
  on conflict (lesson_id, profile_id) do update
    set completed_at = coalesce(p.completed_at, excluded.completed_at);

  -- Open the first closed chapter only when nothing opened is left unfinished,
  -- so undoing and finishing again cannot walk through the whole course.
  if not exists (
    select 1
    from public.theoretical_lesson_progress p
    join public.theoretical_lessons l on l.id = p.lesson_id
    where p.profile_id = v_profile
      and l.course_id = v_course
      and l.deleted_at is null
      and l.is_published
      and p.completed_at is null
  ) then
    v_closed := public.theory_first_closed_lesson(v_course, v_profile);
    if v_closed is not null then
      insert into public.theoretical_lesson_progress (lesson_id, profile_id)
      values (v_closed, v_profile)
      on conflict (lesson_id, profile_id) do nothing;
    end if;
  end if;

  select l.id into v_next
  from public.theoretical_lessons l
  where l.course_id = v_course
    and l.deleted_at is null
    and l.is_published
    and l.sort_order > v_order
  order by l.sort_order
  limit 1;

  if v_next is not null and public.theory_lesson_open_for(v_next, v_profile) then
    return v_next;
  end if;
  return null;
end;
$$;

-- The caller takes "finished" back; the chapter stays open.
create or replace function public.theory_uncomplete_lesson(p_lesson_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_changed integer;
begin
  update public.theoretical_lesson_progress
  set completed_at = null
  where lesson_id = p_lesson_id
    and profile_id = public.current_profile_id()
    and completed_at is not null;
  get diagnostics v_changed = row_count;
  return v_changed > 0;
end;
$$;

-- ---------------------------------------------------------------------------
-- Teacher: open the next chapter for one student ahead of the order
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
  if not (public.is_theory_course_owner(p_course_id) or public.is_admin()) then
    raise exception 'theory_unlock_next_lesson: only the course author or an admin'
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

comment on function public.theory_course_outline(uuid) is
  'Published chapters of a course granted to the caller, each with is_open, has_row and completed_at.';
comment on function public.theory_complete_lesson(uuid) is
  'The caller finishes an open chapter; opens the first closed one when nothing opened is unfinished. Returns the following chapter when it is open.';
comment on function public.theory_uncomplete_lesson(uuid) is
  'The caller takes "finished" back; the chapter stays open.';
comment on function public.theory_unlock_next_lesson(uuid, uuid) is
  'Course author or admin opens the first closed chapter for one student with access. Returns it, or null when all are open.';

revoke execute on function public.is_theory_lesson_course_owner(uuid) from public, anon;
revoke execute on function public.theory_lesson_open_for(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.theory_lesson_is_open(uuid) from public, anon;
revoke execute on function public.theory_course_granted_to(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.theory_first_closed_lesson(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.theory_course_outline(uuid) from public, anon;
revoke execute on function public.theory_complete_lesson(uuid) from public, anon;
revoke execute on function public.theory_uncomplete_lesson(uuid) from public, anon;
revoke execute on function public.theory_unlock_next_lesson(uuid, uuid) from public, anon;

grant execute on function public.is_theory_lesson_course_owner(uuid) to authenticated, service_role;
grant execute on function public.theory_lesson_is_open(uuid) to authenticated, service_role;
grant execute on function public.theory_course_outline(uuid) to authenticated, service_role;
grant execute on function public.theory_complete_lesson(uuid) to authenticated, service_role;
grant execute on function public.theory_uncomplete_lesson(uuid) to authenticated, service_role;
grant execute on function public.theory_unlock_next_lesson(uuid, uuid) to authenticated, service_role;
grant execute on function public.theory_lesson_open_for(uuid, uuid) to service_role;
grant execute on function public.theory_course_granted_to(uuid, uuid) to service_role;
grant execute on function public.theory_first_closed_lesson(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- Read: the student their own rows, the course author their students' rows,
-- admins all. No write policy: writes go through the functions above.
drop policy if exists tlp_select on public.theoretical_lesson_progress;
create policy tlp_select on public.theoretical_lesson_progress
  for select
  to authenticated
  using (
    profile_id = (select public.current_profile_id())
    or (select public.is_admin())
    or public.is_theory_lesson_course_owner(lesson_id)
  );

-- A student reads a chapter only when it is published, granted and open.
drop policy if exists tl_select_student on public.theoretical_lessons;
create policy tl_select_student on public.theoretical_lessons
  for select
  to authenticated
  using (
    deleted_at is null
    and is_published = true
    and (select public.is_student())
    and exists (
      select 1
      from public.theoretical_course_access tca
      where tca.course_id = theoretical_lessons.course_id
        and tca.profile_id = (select public.current_profile_id())
    )
    and public.theory_lesson_is_open(id)
  );

-- ---------------------------------------------------------------------------
-- Backfill: students who already had a course keep every published chapter.
-- Runs once (only while the table is empty), so re-applying opens nothing new.
-- ---------------------------------------------------------------------------

insert into public.theoretical_lesson_progress (lesson_id, profile_id, opened_at)
select l.id, a.profile_id, a.granted_at
from public.theoretical_course_access a
join public.theoretical_lessons l on l.course_id = a.course_id
where l.deleted_at is null
  and l.is_published
  and not exists (select 1 from public.theoretical_lesson_progress)
on conflict (lesson_id, profile_id) do nothing;
