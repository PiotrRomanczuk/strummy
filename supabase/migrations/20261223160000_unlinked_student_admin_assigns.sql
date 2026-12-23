-- A student without an active teacher–student link is given to a teacher by an admin (owner decision
-- 2026-12-23, OpenProject #4082). Until now a teacher could start a collaboration on their own: the lessons
-- insert policy let a teacher schedule a student nobody taught (including after another teacher's
-- collaboration had ended), and the lesson trigger then created the link. The trigger also ran on an update
-- that merely re-sent teacher_id / student_id, so editing an old lesson could reopen an ended link.
--
-- From now on:
-- * may_teach_student(): an active link with the caller, nothing else. Admins keep their own branch in the
--   policies (is_admin()), so they are unaffected.
-- * The lesson link trigger never creates or reopens a link for a signed-in non-admin. It still does for an
--   admin (that is how an admin assigns a student through a lesson) and for server code without a session
--   (service role: Cal.com bookings, calendar imports of a new student, account merges), which checks the
--   relation itself before writing. On update it acts only when the pair really changes.
-- * A teacher's own new student keeps working: the "add student" paths link the teacher first
--   (profiles_link_creating_teacher, ensure_teacher_student_link), so the first lesson finds the link.
-- * A teacher may still edit their own past lessons with a student whose collaboration ended; moving a lesson
--   to a student is checked by a BEFORE UPDATE trigger, which sees the old row. The update policy therefore
--   checks only the teacher, and the trigger checks the pair.
--
-- Additive: two functions replaced with the same signatures, one new function, triggers and one policy
-- dropped and recreated under the same names. The app code running before it keeps working, with one
-- exception that lasts until the same release's app deploy: the lesson form's "new student by e-mail" path
-- created the profile without a link and relied on the lesson to make one; the app now links it first.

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
  );
$$;

comment on function public.may_teach_student(uuid) is
  'True when the caller has an active link with the student (teacher_student_links). A student without one is assigned to a teacher by an admin. Used by the lessons insert and student_song_progress insert policies.';

revoke execute on function public.may_teach_student(uuid) from public, anon;
grant execute on function public.may_teach_student(uuid) to authenticated, service_role;

-- Link trigger: an admin or server code (no session) may start a collaboration through a lesson; a teacher
-- may not. An update re-sending the same pair does nothing.
create or replace function public.lessons_ensure_teacher_student_link()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if new.deleted_at is not null then
    return null;
  end if;
  if public.current_profile_id() is not null and not public.is_admin() then
    return null;
  end if;
  if tg_op = 'UPDATE'
     and new.teacher_id is not distinct from old.teacher_id
     and new.student_id is not distinct from old.student_id then
    return null;
  end if;
  perform public.ensure_teacher_student_link(new.teacher_id, new.student_id, 'lesson');
  return null;
end;
$$;

revoke execute on function public.lessons_ensure_teacher_student_link() from public, anon, authenticated;

drop trigger if exists trg_lessons_ensure_teacher_student_link on public.lessons;
create trigger trg_lessons_ensure_teacher_student_link
  after insert or update of teacher_id, student_id on public.lessons
  for each row execute function public.lessons_ensure_teacher_student_link();

-- A signed-in non-admin may move a lesson only to a student they actively teach.
create or replace function public.lessons_guard_pair_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.current_profile_id() is null or public.is_admin() then
    return new;
  end if;
  if (new.teacher_id is distinct from old.teacher_id or new.student_id is distinct from old.student_id)
     and not public.teacher_teaches_student(new.teacher_id, new.student_id) then
    raise exception 'lesson student is not an active student of this teacher' using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function public.lessons_guard_pair_change() is
  'BEFORE UPDATE on lessons: a signed-in non-admin may change teacher_id/student_id only to a pair with an active teacher_student_links row.';

revoke execute on function public.lessons_guard_pair_change() from public, anon, authenticated;

drop trigger if exists trg_lessons_guard_pair_change on public.lessons;
create trigger trg_lessons_guard_pair_change
  before update of teacher_id, student_id on public.lessons
  for each row execute function public.lessons_guard_pair_change();

-- The pair is checked by the trigger above; the policy keeps the teacher on their own lessons.
drop policy if exists lessons_update_teacher on public.lessons;
create policy lessons_update_teacher on public.lessons
  for update to authenticated
  using ((select public.is_admin()) or teacher_id = (select public.current_profile_id()))
  with check ((select public.is_admin()) or teacher_id = (select public.current_profile_id()));
