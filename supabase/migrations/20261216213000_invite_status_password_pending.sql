-- Invite status and "student joined": an opened invite is not a joined student.
--
-- 2026-12-16 (OpenProject #3996, follow-up to #3761). 20261206130000 took a
-- non-empty encrypted_password as "the student set a password". GoTrue writes
-- that column the moment the invite link is verified, so opening the link alone
-- showed the student as active and told the teacher "student joined".
-- 20261215180000 fixed the same test in profiles_signed_in with the invite's
-- flag raw_user_meta_data.password_pending (true with the invite, false once
-- the student chooses a password). This file applies it to the other two:
--
-- 1. profiles_invite_status: has_credential is false while the flag is true.
-- 2. tr_notify_student_joined: no credential while the flag is true. GoTrue
--    saves the new password and the metadata in separate UPDATEs, so the
--    trigger also fires on raw_user_meta_data; the notification is queued by
--    the update that clears the flag. An account without the flag keeps the
--    old rule, and a metadata change alone never makes it "join".
-- 3. The trigger runs inside GoTrue's transaction, so an error in it failed the
--    sign-in. A notification is not worth that: the error becomes a warning in
--    the Postgres log.
--
-- Additive: create or replace of two functions, one trigger re-created.
-- Safe to re-run.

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
             and coalesce(u.raw_user_meta_data ->> 'password_pending', 'false') <> 'true'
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
  'the account holds a credential and is not marked password_pending by the invite. Admin, or the '
  'teacher of an active link to the student.';

revoke all on function public.profiles_invite_status(uuid[]) from public, anon;
grant execute on function public.profiles_invite_status(uuid[]) to authenticated;

create or replace function public.tr_notify_student_joined()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_student record;
  v_was_pending boolean;
  v_had_credential boolean;
  v_has_credential boolean;
begin
  v_was_pending := coalesce(old.raw_user_meta_data ->> 'password_pending', 'false') = 'true';
  v_had_credential := old.last_sign_in_at is not null
    and not v_was_pending
    and coalesce(old.encrypted_password, '') <> '';
  v_has_credential := new.last_sign_in_at is not null
    and coalesce(new.raw_user_meta_data ->> 'password_pending', 'false') <> 'true'
    and (
      coalesce(new.encrypted_password, '') <> ''
      or exists (select 1 from auth.identities i where i.user_id = new.id and i.provider <> 'email')
    );
  -- Without a password (Google), only the first sign-in counts, or the update
  -- that clears the flag.
  if not v_has_credential
     or v_had_credential
     or (
       old.last_sign_in_at is not null
       and not v_was_pending
       and coalesce(new.encrypted_password, '') = ''
     ) then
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
exception when others then
  raise warning 'tr_notify_student_joined: % (%)', sqlerrm, sqlstate;
  return new;
end;
$$;

revoke all on function public.tr_notify_student_joined() from public, anon, authenticated;

drop trigger if exists trigger_notify_student_joined on auth.users;
create trigger trigger_notify_student_joined
  after update of encrypted_password, last_sign_in_at, raw_user_meta_data on auth.users
  for each row execute function public.tr_notify_student_joined();
