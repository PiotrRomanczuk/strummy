-- An anonymised profile cannot be deleted (OpenProject #1882).
--
-- anonymize_account (migration 20261223170000) keeps the profile row as
-- "Usunięty użytkownik" on purpose: the lessons, assignments, links and
-- billing rows that reference it stay (owner's decision), and so does its
-- record in account_deletion_outcomes (migration 20261223190000, restrict).
-- Deleting the profile would take all of that with it, because those tables
-- reference profiles with on delete cascade. Two places could do it from a
-- signed-in session: the admin branch of teacher_delete_shadow_student (an
-- anonymised profile is a shadow profile without an account) and the admin's
-- plain DELETE on profiles.
--
-- 1. profiles_anonymized_kept: BEFORE DELETE on profiles. A row whose address
--    is the anonymisation marker (is_anonymized_profile_email, the one
--    definition) is refused with SQLSTATE AN410 for every request made by a
--    signed-in or anonymous user (auth.role() authenticated / anon), whatever
--    function the delete runs in. The service role and a direct database
--    session (no request: maintenance, the test cleanup) may still delete it;
--    the outcome row (restrict) has to go first then, which is the explicit
--    step. SECURITY DEFINER so the helper is callable whoever deletes, like
--    profiles_anonymized_stays_closed; it reads OLD and the request's role only.
--
-- 2. teacher_delete_shadow_student: the same refusal with the same code,
--    after its permission check and before the delete, so the caller gets a
--    fixed answer instead of a cascade or a trigger message. Compared with
--    its latest definition (migration 20261215140000) only that one `if` is
--    new; the comment and grants are repeated unchanged.
--
-- Additive: a new function and trigger, a function replaced with one more
-- refusal.

create or replace function public.profiles_anonymized_kept()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if public.is_anonymized_profile_email(old.email::text)
     and coalesce(auth.role(), '') in ('authenticated', 'anon') then
    raise exception 'profiles: an anonymised profile is kept and cannot be deleted'
      using errcode = 'AN410';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_profiles_anonymized_kept on public.profiles;
create trigger trg_profiles_anonymized_kept
  before delete on public.profiles
  for each row execute function public.profiles_anonymized_kept();

revoke all on function public.profiles_anonymized_kept() from public, anon, authenticated;

comment on function public.profiles_anonymized_kept() is
  'Refuses (AN410) deleting an anonymised profile from a signed-in or anonymous request; its lessons, links and billing stay. See migration 20261223200000.';

create or replace function public.teacher_delete_shadow_student(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_me uuid := public.current_profile_id();
begin
  if (select auth.uid()) is null then
    raise exception 'teacher_delete_shadow_student: not signed in' using errcode = '42501';
  end if;

  if not (
    public.is_admin()
    or (
      public.is_teacher()
      and public.teacher_teaches_student(v_me, p_student_id)
      and not exists (
        select 1 from public.teacher_student_links k
        where k.student_id = p_student_id and k.teacher_id <> v_me
      )
    )
  ) then
    raise exception 'teacher_delete_shadow_student: not your student' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.profiles p
    where p.id = p_student_id and public.is_anonymized_profile_email(p.email::text)
  ) then
    raise exception 'teacher_delete_shadow_student: anonymised profile is kept' using errcode = 'AN410';
  end if;

  delete from public.profiles p
  where p.id = p_student_id
    and p.is_shadow
    and p.user_id is null
    and not p.is_admin
    and not p.is_teacher;

  if not found then
    raise exception 'teacher_delete_shadow_student: not an unclaimed student' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.teacher_delete_shadow_student(uuid) is
  'Teacher (or admin) deletes an unclaimed (shadow) student only they teach. Raises when nothing was deleted (#3731).';

revoke execute on function public.teacher_delete_shadow_student(uuid) from public, anon;
grant execute on function public.teacher_delete_shadow_student(uuid) to authenticated, service_role;
