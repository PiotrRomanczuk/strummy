-- Migration: public.current_user_has_credential() — file the dev-only function
-- ============================================================================
-- Date: 2026-12-16.
--
-- StrummyDevelopment has had this function since the work on #3732 (invited
-- student without a password), but no migration created it, so `db-parity`
-- fails on every PR ("production + the migrations it lacks" ≠ dev). #3732
-- shipped another way (PR #1566, invite metadata); nothing calls the function
-- today. This file records it exactly as dev holds it, so every database has
-- the same schema.
--
-- SECURITY DEFINER because it reads auth.users / auth.identities. It answers
-- only about the caller (auth.uid()), returns a boolean, and pins search_path.
-- Callable by signed-in users and the service role, never by anon.
--
-- Additive and idempotent: create or replace, revokes and grants.
-- ============================================================================

create or replace function public.current_user_has_credential()
  returns boolean
  language sql
  stable
  security definer
  set search_path to 'pg_catalog', 'public', 'auth', 'pg_temp'
as $$
  select exists (
    select 1
      from auth.users u
     where u.id = (select auth.uid())
       and (
         coalesce(u.encrypted_password, '') <> ''
         or exists (
           select 1 from auth.identities i
            where i.user_id = u.id and i.provider <> 'email'
         )
       )
  );
$$;

comment on function public.current_user_has_credential() is
  'True when the signed-in account has a password or an OAuth identity, i.e. can sign in again. False for an invited student who never set a password (#3732).';

revoke all on function public.current_user_has_credential() from public, anon;
grant execute on function public.current_user_has_credential() to authenticated, service_role;
