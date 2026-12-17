-- Invite status for the teacher, and a notification when the student joins
-- ============================================================================
-- Date: 2026-12-06. OpenProject #2714 (student journey review, 2026-12-06).
--
-- The teacher saw only an "Invite" / "Resend" button: not when the invite went
-- out, whether it expired (links live 24 h, supabase/config.toml otp_expiry),
-- or whether the student ever set a password.
--
-- 1. profiles_invite_status(ids): GoTrue already records every send on the
--    account — invited_at for an invite, recovery_sent_at for the password
--    link a re-sent invite becomes once the first link was opened
--    (lib/auth/invite-delivery.ts). Reading them covers every path that
--    invites (invite button, new-student form, admin invite) without the app
--    writing a second copy. A recovery mail counts only while the account
--    holds no credential: for such an account it can only be a re-sent invite.
--    "Credential" is the same test as profiles_signed_in (20261203134000).
--    Admin, or the teacher of an active link to the student — not any teacher.
--
-- 2. student_joined: queued for each active teacher of a student the moment
--    the student's account first holds a credential — a password set from the
--    invite link, or a first sign-in with Google. Once per teacher and student.
--
-- Additive only: one enum value, two functions, one trigger.
-- ============================================================================

alter type public.notification_type add value if not exists 'student_joined';

create or replace function public.profiles_invite_status(p_profile_ids uuid[])
returns table (profile_id uuid, invite_sent_at timestamptz, has_credential boolean)
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  with accounts as (
    select p.id as profile_id,
           u.invited_at,
           u.recovery_sent_at,
           (
             u.last_sign_in_at is not null
             and (
               coalesce(u.encrypted_password, '') <> ''
               or exists (
                 select 1 from auth.identities i
                  where i.user_id = u.id and i.provider <> 'email'
               )
             )
           ) as has_credential
      from public.profiles p
      left join auth.users u on u.id = p.user_id
     where p.id = any(p_profile_ids)
       and (
         public.is_admin()
         or public.teacher_teaches_student(public.current_profile_id(), p.id)
       )
  )
  select a.profile_id,
         case
           when a.has_credential then a.invited_at
           else greatest(a.invited_at, a.recovery_sent_at)
         end,
         coalesce(a.has_credential, false)
    from accounts a;
$$;

comment on function public.profiles_invite_status(uuid[]) is
  'Per profile: when the last invite (or re-sent invite as a password link) went out, and whether '
  'the account holds a credential. Admin, or the teacher of an active link to the student.';

revoke all on function public.profiles_invite_status(uuid[]) from public;
grant execute on function public.profiles_invite_status(uuid[]) to authenticated;

create or replace function public.tr_notify_student_joined()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_student record;
  v_had_credential boolean;
  v_has_credential boolean;
begin
  v_had_credential := old.last_sign_in_at is not null
    and coalesce(old.encrypted_password, '') <> '';
  v_has_credential := new.last_sign_in_at is not null
    and (
      coalesce(new.encrypted_password, '') <> ''
      or exists (select 1 from auth.identities i where i.user_id = new.id and i.provider <> 'email')
    );
  -- A Google account signs in for the first time: no earlier sign-in at all.
  if not v_has_credential
     or v_had_credential
     or (old.last_sign_in_at is not null and coalesce(new.encrypted_password, '') = '') then
    return new;
  end if;

  select p.id, nullif(btrim(p.full_name), '') as full_name
    into v_student
    from public.profiles p
   where p.user_id = new.id and p.is_student is true
   limit 1;
  if v_student.id is null then
    return new;
  end if;

  insert into public.notification_queue (
    notification_type, recipient_profile_id, template_data, scheduled_for, priority,
    entity_type, entity_id
  )
  select 'student_joined', k.teacher_id,
         jsonb_strip_nulls(jsonb_build_object(
           'studentName', v_student.full_name,
           'studentId', v_student.id
         )),
         now(), 6, 'profile', v_student.id
    from public.teacher_student_links k
   where k.student_id = v_student.id
     and k.ended_at is null
     and not exists (
       select 1 from public.notification_queue nq
        where nq.notification_type = 'student_joined'
          and nq.recipient_profile_id = k.teacher_id
          and nq.entity_id = v_student.id
          and nq.status <> 'cancelled'
     );
  return new;
end;
$$;

drop trigger if exists trigger_notify_student_joined on auth.users;
create trigger trigger_notify_student_joined
  after update of encrypted_password, last_sign_in_at on auth.users
  for each row execute function public.tr_notify_student_joined();
