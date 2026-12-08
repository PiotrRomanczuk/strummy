-- An explicit teacher↔student relationship (#1073, OpenProject 123): public.teacher_student_links is THE
-- definition of "own student" (Teaches, CONTEXT.md). Until now the pair existed only through lessons (the
-- teacher_students view), so a non-admin teacher could not see, schedule or assign to a student they had just
-- added, and nothing could end the relationship.
--
-- * One row per collaboration: created_at → ended_at (null = active). At most one active row per pair; ending
--   keeps the row as history, a later lesson starts a new one.
-- * Links are written by the database, not the app, so every path is covered:
--     - every lesson insert (and a lesson moved to another teacher/student or restored) ensures an active link
--       (lesson form, /api/lessons, bulk, recurring, Cal.com, Google Calendar import, admin tools);
--     - a profile a teacher inserts as a student with their own client (the "add student" shadow path) gets a
--       link to that teacher;
--     - server code that creates a student with the service role and no lesson (POST /api/users with an
--       e-mail) calls ensure_teacher_student_link() itself.
-- * Readers switch to the link: the teacher_students view (lesson form, roster, quick assign, StudentAccess),
--   teacher_teaches_student() (side-table policies) and may_teach_student() (lessons insert/update policies).
--   Lessons are not kept as a second source: the backfill below plus the lesson trigger make every non-deleted
--   lesson pair an active link, and a second source would make "end collaboration" impossible.
-- * Ending: the teacher (or an admin) sets ended_at. The student keeps the account, lessons and history; the
--   teacher stops seeing the student in lists and side tables. Only an admin can reopen an ended row.
--
-- Additive: one new table with policies, three new functions, two triggers, a backfill (insert only), the view
-- and two functions replaced in place with the same signatures.

create table if not exists public.teacher_student_links (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles (id) on delete cascade,
  student_id  uuid not null references public.profiles (id) on delete cascade,
  source      text not null default 'manual',
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,
  constraint teacher_student_links_distinct check (teacher_id <> student_id),
  constraint teacher_student_links_source check (source in ('backfill', 'lesson', 'created', 'manual')),
  constraint teacher_student_links_ended_after check (ended_at is null or ended_at >= created_at)
);

comment on table public.teacher_student_links is
  'Teacher↔student collaborations: the definition of "own student". ended_at null = active; at most one active row per pair. Written by triggers on lessons/profiles and by ensure_teacher_student_link().';

create unique index if not exists teacher_student_links_active_uidx
  on public.teacher_student_links (teacher_id, student_id) where ended_at is null;
create index if not exists ix_teacher_student_links_student
  on public.teacher_student_links (student_id) where ended_at is null;

alter table public.teacher_student_links enable row level security;

drop policy if exists teacher_student_links_select on public.teacher_student_links;
create policy teacher_student_links_select on public.teacher_student_links
  for select to authenticated
  using (
    (select public.is_admin())
    or teacher_id = (select public.current_profile_id())
    or student_id = (select public.current_profile_id())
  );

drop policy if exists teacher_student_links_insert_admin on public.teacher_student_links;
create policy teacher_student_links_insert_admin on public.teacher_student_links
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists teacher_student_links_update on public.teacher_student_links;
create policy teacher_student_links_update on public.teacher_student_links
  for update to authenticated
  using ((select public.is_admin()) or teacher_id = (select public.current_profile_id()))
  with check ((select public.is_admin()) or teacher_id = (select public.current_profile_id()));

drop policy if exists teacher_student_links_delete_admin on public.teacher_student_links;
create policy teacher_student_links_delete_admin on public.teacher_student_links
  for delete to authenticated
  using ((select public.is_admin()));

revoke all on public.teacher_student_links from anon, authenticated;
grant select, insert, delete on public.teacher_student_links to authenticated;
grant update (ended_at) on public.teacher_student_links to authenticated;
grant all on public.teacher_student_links to service_role;

-- A signed-in non-admin may only end an active link, never reopen or back-date one.
create or replace function public.teacher_student_links_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_profile_id() is null or public.is_admin() then
    return new;
  end if;
  if old.ended_at is not null then
    raise exception 'an ended collaboration cannot be changed' using errcode = '42501';
  end if;
  if new.ended_at is not null then
    new.ended_at := now();
  end if;
  return new;
end;
$$;

revoke execute on function public.teacher_student_links_guard_update() from public, anon;

drop trigger if exists trg_teacher_student_links_guard_update on public.teacher_student_links;
create trigger trg_teacher_student_links_guard_update
  before update on public.teacher_student_links
  for each row execute function public.teacher_student_links_guard_update();

-- Idempotent: an active link already there is left as it is.
create or replace function public.ensure_teacher_student_link(
  p_teacher_id uuid, p_student_id uuid, p_source text default 'manual'
)
returns void
language sql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  insert into public.teacher_student_links (teacher_id, student_id, source)
  select p_teacher_id, p_student_id, p_source
  where p_teacher_id is not null and p_student_id is not null and p_teacher_id <> p_student_id
  on conflict (teacher_id, student_id) where ended_at is null do nothing;
$$;

comment on function public.ensure_teacher_student_link(uuid, uuid, text) is
  'Creates an active teacher↔student link unless one exists. Server-side only (service_role); triggers call it for lessons and teacher-created students.';

revoke execute on function public.ensure_teacher_student_link(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ensure_teacher_student_link(uuid, uuid, text) to service_role;

create or replace function public.lessons_ensure_teacher_student_link()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.deleted_at is null then
    perform public.ensure_teacher_student_link(new.teacher_id, new.student_id, 'lesson');
  end if;
  return null;
end;
$$;

revoke execute on function public.lessons_ensure_teacher_student_link() from public, anon, authenticated;

drop trigger if exists trg_lessons_ensure_teacher_student_link on public.lessons;
create trigger trg_lessons_ensure_teacher_student_link
  after insert or update of teacher_id, student_id, deleted_at on public.lessons
  for each row execute function public.lessons_ensure_teacher_student_link();

-- A teacher who inserts a student profile with their own client (POST /api/users without e-mail) teaches it.
create or replace function public.profiles_link_creating_teacher()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_creator uuid := public.current_profile_id();
begin
  if new.is_student and v_creator is not null
     and exists (select 1 from public.profiles p where p.id = v_creator and p.is_teacher) then
    perform public.ensure_teacher_student_link(v_creator, new.id, 'created');
  end if;
  return null;
end;
$$;

revoke execute on function public.profiles_link_creating_teacher() from public, anon, authenticated;

drop trigger if exists trg_profiles_link_creating_teacher on public.profiles;
create trigger trg_profiles_link_creating_teacher
  after insert on public.profiles
  for each row execute function public.profiles_link_creating_teacher();

-- Backfill 1: every teacher/student pair with a non-deleted lesson (what teacher_students showed until now).
insert into public.teacher_student_links (teacher_id, student_id, source, created_at)
select l.teacher_id, l.student_id, 'backfill', min(l.created_at)
  from public.lessons l
 where l.deleted_at is null and l.teacher_id <> l.student_id
 group by l.teacher_id, l.student_id
on conflict (teacher_id, student_id) where ended_at is null do nothing;

-- Backfill 2: students a teacher created (auth_events 'shadow_user_created': actor = creator's auth id,
-- user_id = the new profile). auth_events is not in every stack, hence the guard.
do $backfill$
begin
  if to_regclass('public.auth_events') is not null then
    execute $q$
      insert into public.teacher_student_links (teacher_id, student_id, source, created_at)
      select t.id, s.id, 'backfill', min(e.occurred_at)
        from public.auth_events e
        join public.profiles t on t.user_id = e.actor_id and t.is_teacher
        join public.profiles s on s.id = e.user_id and s.is_student
       where e.event_type::text = 'shadow_user_created' and e.success and t.id <> s.id
       group by t.id, s.id
      on conflict (teacher_id, student_id) where ended_at is null do nothing
    $q$;
  end if;
end
$backfill$;

-- Readers: same names and signatures, now over the link.
create or replace view public.teacher_students with (security_invoker = true) as
  select teacher_id, student_id
    from public.teacher_student_links
   where ended_at is null;

-- Over one table the view is auto-updatable; it is a read model only (links change through the table).
revoke all on public.teacher_students from anon;
revoke insert, update, delete on public.teacher_students from authenticated;
grant select on public.teacher_students to authenticated, service_role;

comment on view public.teacher_students is
  'Active teacher-student pairs (teacher_student_links with ended_at null). A student appears here from the moment a teacher adds them or gives them a first lesson, until the collaboration is ended.';

create or replace function public.teacher_teaches_student(_teacher_id uuid, _student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1 from public.teacher_student_links k
    where k.teacher_id = _teacher_id and k.student_id = _student_id and k.ended_at is null
  );
$$;

create or replace function public.may_teach_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
      select 1 from public.teacher_student_links k
      where k.student_id = p_student_id
        and k.ended_at is null
        and k.teacher_id = public.current_profile_id()
    )
    or not exists (
      select 1 from public.teacher_student_links k
      where k.student_id = p_student_id
        and k.ended_at is null
    );
$$;

comment on function public.may_teach_student(uuid) is
  'True when the caller has an active link with the student (teacher_student_links) or nobody does. Used by the lessons insert/update policies so a teacher cannot take over another teacher''s student.';
