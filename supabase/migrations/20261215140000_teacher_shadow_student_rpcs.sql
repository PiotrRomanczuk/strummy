-- A teacher invites and deletes their own unclaimed (shadow) student (#3730, #3731).
--
-- Both actions wrote public.profiles with the teacher's own client. The
-- UPDATE policy (profiles_update_own) admits only the row owner and admins,
-- and the DELETE policy (profiles_admin_delete) only admins, so for a teacher
-- the statement matched 0 rows and returned no error: "Delete profile" showed
-- success and left the student in place, and "Invite" failed with "Set an
-- invite email for this unclaimed profile" after a save that never happened
-- (audit of dev, 2026-12-15).
--
-- Widening either policy would hand the teacher every column and every row a
-- policy cannot narrow by relationship, so each write goes through one
-- SECURITY DEFINER function (ADR-0001), as teacher_update_student does:
--
--   * the caller is an admin, or a teacher who teaches the student (an active
--     teacher_student_links row: the definition of "own student");
--   * the target is an unclaimed profile: is_shadow, no sign-in account, not
--     an admin or a teacher;
--   * deleting also requires that no other teacher has ever been linked to
--     the student, so one teacher cannot remove a student another teacher
--     shares;
--   * a call that changes nothing raises, so the app never reports a success
--     that did not happen.
--
-- invite_email is normalised by the profiles_normalize_invite_email trigger.
--
-- Additive: two new functions. Safe to re-run.

create or replace function public.teacher_set_shadow_invite_email(p_student_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'teacher_set_shadow_invite_email: not signed in' using errcode = '42501';
  end if;

  if p_email is null or btrim(p_email) = '' then
    raise exception 'teacher_set_shadow_invite_email: an e-mail is required' using errcode = '22023';
  end if;

  if not (
    public.is_admin()
    or (
      public.is_teacher()
      and public.teacher_teaches_student(public.current_profile_id(), p_student_id)
    )
  ) then
    raise exception 'teacher_set_shadow_invite_email: not your student' using errcode = '42501';
  end if;

  update public.profiles p
  set invite_email = btrim(p_email),
      updated_at = now()
  where p.id = p_student_id
    and p.is_shadow
    and p.user_id is null
    and not p.is_admin
    and not p.is_teacher;

  if not found then
    raise exception 'teacher_set_shadow_invite_email: not an unclaimed student' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.teacher_set_shadow_invite_email(uuid, text) is
  'Teacher (or admin) sets the invite e-mail of an unclaimed (shadow) student they teach. Raises when nothing was changed (#3730).';

revoke execute on function public.teacher_set_shadow_invite_email(uuid, text) from public, anon;
grant execute on function public.teacher_set_shadow_invite_email(uuid, text) to authenticated, service_role;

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
