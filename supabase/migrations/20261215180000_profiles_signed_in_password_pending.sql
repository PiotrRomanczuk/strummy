-- profiles_signed_in: an opened invite without a chosen password is not claimed.
--
-- 2026-12-15 (OpenProject #3761, found while fixing #3732). 20261203134000
-- treated a non-empty encrypted_password as "can sign in again". On the dev
-- stack GoTrue writes encrypted_password the moment the invite link is
-- verified, before the student chooses anything, so an invitee who closed the
-- tab still counted as signed in: "Resend invite" disappeared and
-- sendUserInvite refused with "already signed in".
--
-- Since #3732 the invite sets raw_user_meta_data.password_pending = true and
-- the password forms set it to false. An account still marked pending is not
-- claimed. Accounts invited earlier carry no flag and keep the old rule.
-- Same signature and gate, so every caller keeps working unchanged.
--
-- Additive: create or replace of an existing function. Safe to re-run.

create or replace function public.profiles_signed_in(p_profile_ids uuid[])
returns table (profile_id uuid)
language sql
stable
security definer
set search_path = public, auth
as $$
  select p.id
    from public.profiles p
    join auth.users u on u.id = p.user_id
   where p.id = any(p_profile_ids)
     and u.last_sign_in_at is not null
     and coalesce(u.raw_user_meta_data ->> 'password_pending', 'false') <> 'true'
     and (
       coalesce(u.encrypted_password, '') <> ''
       or exists (
         select 1
           from auth.identities i
          where i.user_id = u.id
            and i.provider <> 'email'
       )
     )
     and (public.is_admin() or public.is_teacher());
$$;

comment on function public.profiles_signed_in(uuid[]) is
  'Given profile ids, returns those whose linked auth user has signed in AND '
  'holds a credential (a password or an OAuth identity) AND is not marked '
  'password_pending by the invite. Admin/teacher only. An invited student who '
  'opened the link but never set a password is not returned, so the teacher '
  'can send them a password link.';

revoke all on function public.profiles_signed_in(uuid[]) from public, anon;
grant execute on function public.profiles_signed_in(uuid[]) to authenticated;
