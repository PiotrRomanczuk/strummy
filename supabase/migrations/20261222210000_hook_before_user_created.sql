-- GoTrue "Before User Created" hook: an account may be created only for an
-- address somebody already added as a profile.
--
-- The same rule as lib/auth/signup-gate.ts, enforced by the auth server itself,
-- so it covers every way an account comes to exist through GoTrue: sign-up, a
-- first Google sign-in, an invite, a generated link. `auth.admin.createUser`
-- (service role) does not run this hook.
--
-- Creating the function changes nothing on its own. The auth server starts
-- calling it when GOTRUE_HOOK_BEFORE_USER_CREATED_* are set:
-- scripts/ops/restore-gotrue-mail-urls.py <stack> --policy.

create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
begin
  -- The profiles handle_new_user can claim: invited, or carrying the address
  -- directly, and not linked to an account yet.
  if v_email <> '' and exists (
    select 1
      from public.profiles p
     where p.user_id is null
       and (lower(p.invite_email::text) = v_email or lower(p.email::text) = v_email)
  ) then
    return '{}'::jsonb;
  end if;

  -- Same sentence as SIGNUP_CLOSED_ERROR (lib/auth/registration.constants.ts).
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Strummy is invite-only during the beta. Leave your details at /for-teachers and I will set you up.'
  ));
end;
$$;

comment on function public.hook_before_user_created(jsonb) is
  'GoTrue Before User Created hook: refuses an account for an address no unclaimed profile is waiting for.';

-- Only the auth server may call it: a client could otherwise ask which
-- addresses are expected.
revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
