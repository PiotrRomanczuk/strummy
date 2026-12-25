-- Migration: the RLS role helpers answer only for an active caller
-- ============================================================================
-- Date: 2026-12-23. OpenProject #4060.
--
-- Deactivating a person bans their sign-in account and sets
-- profiles.is_active = false + deleted_at. PostgREST accepts an access token on
-- its signature and expiry, so the database itself has to know that the caller
-- behind a valid token was deactivated.
--
-- The helpers that identify the caller treat a deactivated or
-- soft-deleted profile as no profile: is_admin, is_teacher, is_admin_or_teacher,
-- is_student and is_parent answer false, current_profile_id answers null, and
-- staff_may_read_profile answers false. The definition of "active" is the one
-- the app uses (lib/auth/loadAuthedProfile.ts, isActiveProfile): is_active and
-- no deleted_at. Reactivation clears both, so access comes back at once too.
--
-- Each body is the live definition (the latest file: 20260728110000 for the
-- first four, 20260718090300 for current_profile_id, 20260727100000 for
-- is_parent, 20261223150000 for staff_may_read_profile) plus one predicate;
-- language, volatility, SECURITY DEFINER, search_path and signature are
-- unchanged, so policies, grants (20261208090500, 20261208090300) and comments
-- stay as they are. `create or replace` keeps the grants of an existing function.
--
-- Not covered here: policies that compare a column with auth.uid() directly
-- (own profile row, api_keys, user_integrations, webhook_subscriptions,
-- apple_shortcut_song_import_log, song_of_the_week), and the two read-all
-- policies (skills, song_sections).
--
-- Additive: create or replace only. Safe to re-run.
-- ============================================================================

create or replace function public.is_admin()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.is_admin and p.is_active and p.deleted_at is null);
$function$;

create or replace function public.is_admin_or_teacher()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and (p.is_admin or p.is_teacher) and p.is_active and p.deleted_at is null);
$function$;

create or replace function public.is_student()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.is_student and p.is_active and p.deleted_at is null);
$function$;

create or replace function public.is_teacher()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select exists (select 1 from public.profiles p where p.user_id = (select auth.uid()) and p.is_teacher and p.is_active and p.deleted_at is null);
$function$;

create or replace function public.is_parent()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
        SELECT EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.user_id = (SELECT auth.uid()) AND p.is_parent AND p.is_active AND p.deleted_at IS NULL
        );
      $function$;

create or replace function public.current_profile_id()
 returns uuid
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select id from public.profiles where user_id = (select auth.uid()) and is_active and deleted_at is null;
$function$;

create or replace function public.staff_may_read_profile(p_profile_id uuid, p_is_being_added boolean)
 returns boolean
 language sql
 stable security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
  select exists (
    select 1
      from public.profiles me
     where me.user_id = (select auth.uid())
       and me.is_teacher
       and me.is_active
       and me.deleted_at is null
       and (
         p_is_being_added
         or exists (
           select 1 from public.teacher_student_links k
            where k.teacher_id = me.id and k.student_id = p_profile_id
         )
         or exists (
           select 1
             from public.profiles child
             join public.teacher_student_links k on k.student_id = child.id
            where child.parent_id = p_profile_id and k.teacher_id = me.id
         )
       )
  );
$function$;

-- Grants, repeated here so this file alone states who may call each function
-- (the same as 20261208090500, 20261208090300 and 20261223150000).
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_teacher() from public, anon;
revoke all on function public.is_admin_or_teacher() from public, anon;
revoke all on function public.is_student() from public, anon;
revoke all on function public.is_parent() from public, anon;
revoke all on function public.current_profile_id() from public, anon;
revoke all on function public.staff_may_read_profile(uuid, boolean) from public, anon;

grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_teacher() to authenticated, service_role;
grant execute on function public.is_admin_or_teacher() to authenticated, service_role;
grant execute on function public.is_student() to authenticated, service_role;
grant execute on function public.is_parent() to authenticated, service_role;
grant execute on function public.current_profile_id() to authenticated, service_role;
grant execute on function public.staff_may_read_profile(uuid, boolean) to authenticated, service_role;
