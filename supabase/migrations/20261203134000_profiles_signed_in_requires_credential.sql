-- profiles_signed_in: "has signed in" now means "can sign in again".
--
-- 2026-12-03 (Strummy onboarding review, P6). Opening the invite link signs the
-- student in — auth.users.last_sign_in_at is set before they choose a password.
-- A student who closed the tab at "set your password" therefore counted as
-- signed in: the "Resend invite" button disappeared from the teacher's list and
-- detail pages, and sendUserInvite refused with "already signed in". The
-- account had no way to sign in and no way to get a new link.
--
-- The robust signal is whether the account holds a credential: a password
-- (encrypted_password is NULL or '' until one is set) or an OAuth identity
-- (Google), on top of having signed in at all. Same signature, same gate
-- (admin/teacher only), so every caller keeps working unchanged.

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
  'holds a credential (a password or an OAuth identity). Admin/teacher only. '
  'An invited student who opened the link but never set a password is not '
  'returned, so the teacher can send them a password link.';

revoke all on function public.profiles_signed_in(uuid[]) from public;
grant execute on function public.profiles_signed_in(uuid[]) to authenticated;
