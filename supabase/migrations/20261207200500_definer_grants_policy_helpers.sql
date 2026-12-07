-- Migration: EXECUTE grants of the role helpers used by RLS policies
-- ============================================================================
-- Date: 2026-12-07. Standard: docs/BACKEND_STANDARDS.md rule 18.
--
-- is_admin, is_teacher, is_admin_or_teacher, current_profile_id,
-- is_demo_profile and is_development_viewer (SECURITY DEFINER) and
-- owns_content (invoker, calls the first three) are read by RLS policies.
-- A role that a policy applies to must be able to execute the functions in
-- it. Since 20261207200400 every policy in public applies to authenticated
-- (or service_role) only, so anon no longer needs them; signed-in users and
-- the service role keep them.
--
-- Guard: the file refuses to run while any policy that still applies to anon
-- (PUBLIC or anon, any schema) calls one of these functions — on a database
-- without 20261207200400 the revoke would turn anon's empty results into
-- permission errors. The transaction then stops before any revoke.
--
-- Known effect: app/api/external/database/status/route.ts ("test" action)
-- calls is_admin through lib/api/database-router.ts with the anon key; that
-- diagnostic now reports the RPC as refused instead of `false`.
--
-- Additive: revokes and grants only. Safe to re-run.
-- ============================================================================

do $$
declare
  v_hits text;
begin
  select string_agg(format('%I.%I: %I', schemaname, tablename, policyname), ', ')
    into v_hits
    from pg_policies
   where roles && array['public', 'anon']::name[]
     and coalesce(qual, '') || ' ' || coalesce(with_check, '')
         ~ '\m(is_admin|is_teacher|is_admin_or_teacher|current_profile_id|is_demo_profile|is_development_viewer|owns_content)\(';
  if v_hits is not null then
    raise exception 'policies applying to anon still call a role helper: %', v_hits
      using hint = 'apply 20261207200400_policies_to_authenticated.sql first';
  end if;
end
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_teacher() from public, anon;
revoke all on function public.is_admin_or_teacher() from public, anon;
revoke all on function public.current_profile_id() from public, anon;
revoke all on function public.is_demo_profile(uuid) from public, anon;
revoke all on function public.is_development_viewer() from public, anon;
revoke all on function public.owns_content(uuid) from public, anon;

grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_teacher() to authenticated, service_role;
grant execute on function public.is_admin_or_teacher() to authenticated, service_role;
grant execute on function public.current_profile_id() to authenticated, service_role;
grant execute on function public.is_demo_profile(uuid) to authenticated, service_role;
grant execute on function public.is_development_viewer() to authenticated, service_role;
grant execute on function public.owns_content(uuid) to authenticated, service_role;
