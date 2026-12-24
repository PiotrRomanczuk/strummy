-- The public demo accounts read the shared data but do not change it, and the
-- skills catalogue is written by admins only (owner's decision, 2026-12-24;
-- the catalogue: 2026-12-04).
--
-- The demo login is public by design (lib/demo/demo-accounts.constants.ts) and
-- its session is a normal one, so what it may write has to be settled here,
-- not only in the app (guardTestAccountMutation).
--
-- 1. demo_account_shared_data_guard: BEFORE INSERT/UPDATE/DELETE. A demo
--    account is one whose sign-in address is in the demo cohort's domain
--    (*@strummy.app), whatever its profile says. The address is read from
--    auth.users, not from the profile. `is_development` alone would not do:
--    the RLS fixtures carry it too, and they write as ordinary teachers.
--      - tables everybody shares: refused;
--      - tables about one student (the trigger's argument names the column):
--        allowed for the demo cohort's own students only, so the demo studio
--        stays usable.
--    A trigger, not a policy, because it also holds inside SECURITY DEFINER
--    functions (soft_delete_song_with_cascade). The service role and direct
--    database sessions have no auth.uid() and are not affected.
-- 2. demo_account_profile_guard: in its own profile a demo account edits the
--    display and contact fields only, whatever its role. The app's own demo
--    checks (guardTestAccountMutation, guardDemoAI) read is_development there.
-- 3. demo_people_only: restrictive policies, for reading and writing. A demo
--    account works with the demo cohort's people only, whatever its role lets
--    an ordinary teacher do.
-- 4. skills: restrictive policies, so that the existing "Admins and teachers
--    can manage skills" no longer lets a teacher change the common catalogue.
--    Deleting a skill cascades to every student's assessment of it.
--
-- Additive: three functions, triggers and restrictive policies. Safe to re-run.

create or replace function public.is_demo_account()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid() and lower(u.email::text) like '%@strummy.app'
  );
$$;

-- A policy runs it as the caller, so signed-in users need it. It answers only
-- about the caller.
revoke all on function public.is_demo_account() from public, anon;
grant execute on function public.is_demo_account() to authenticated, service_role;

comment on function public.is_demo_account() is
  'Whether the caller is a public demo account (sign-in address *@strummy.app, whatever its role). See migration 20261224160000.';

create or replace function public.demo_account_shared_data_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_allowed boolean := false;
begin
  if public.is_demo_account() then
    if tg_nargs = 1 then
      v_allowed :=
        (tg_op = 'INSERT' or public.is_demo_profile((to_jsonb(old) ->> tg_argv[0])::uuid))
        and (tg_op = 'DELETE' or public.is_demo_profile((to_jsonb(new) ->> tg_argv[0])::uuid));
    end if;
    if not v_allowed then
      -- Same sentence as TEST_ACCOUNT_MUTATION_ERROR (lib/auth/test-account-guard.ts).
      raise exception 'This action is not available on test accounts' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.demo_account_shared_data_guard() from public, anon, authenticated;

comment on function public.demo_account_shared_data_guard() is
  'Refuses (42501) writes to shared tables, and to rows of students outside the demo cohort, from a demo account (*@strummy.app). See migration 20261224160000.';

create or replace function public.demo_account_profile_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_editable constant text[] := array[
    'full_name', 'first_name', 'last_name', 'phone', 'avatar_url', 'locale', 'updated_at'
  ];
begin
  -- Triggers and SECURITY DEFINER functions run as another role and keep working.
  if current_user = 'authenticated'
    and public.is_demo_account()
    and (to_jsonb(new) - v_editable) is distinct from (to_jsonb(old) - v_editable)
  then
    raise exception 'This action is not available on test accounts' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.demo_account_profile_guard() from public, anon, authenticated;

comment on function public.demo_account_profile_guard() is
  'A demo account (*@strummy.app) edits only display and contact fields of a profile. See migration 20261224160000.';

drop trigger if exists trg_demo_account_profile_guard on public.profiles;
create trigger trg_demo_account_profile_guard
  before update on public.profiles
  for each row execute function public.demo_account_profile_guard();

do $$
declare
  t text;
begin
  -- Shared by everybody.
  foreach t in array array[
    'songs', 'song_sections', 'song_videos', 'spotify_matches', 'drive_files', 'skills',
    'theoretical_courses', 'theoretical_lessons',
    'content_posts', 'content_post_metrics', 'hashtag_sets', 'sync_conflicts'
  ] loop
    execute format('drop trigger if exists trg_demo_account_guard on public.%I', t);
    execute format(
      'create trigger trg_demo_account_guard before insert or update or delete on public.%I '
      'for each row execute function public.demo_account_shared_data_guard()', t);
  end loop;
  -- About one student.
  foreach t in array array[
    'student_repertoire', 'student_skills', 'student_feature_access', 'song_requests'
  ] loop
    execute format('drop trigger if exists trg_demo_account_guard on public.%I', t);
    execute format(
      'create trigger trg_demo_account_guard before insert or update or delete on public.%I '
      'for each row execute function public.demo_account_shared_data_guard(''student_id'')', t);
  end loop;
end $$;

drop trigger if exists trg_demo_account_guard on public.theoretical_course_access;
create trigger trg_demo_account_guard
  before insert or update or delete on public.theoretical_course_access
  for each row execute function public.demo_account_shared_data_guard('profile_id');

drop policy if exists demo_people_only on public.profiles;
create policy demo_people_only on public.profiles
  as restrictive for all to authenticated
  using (
    not (select public.is_demo_account())
    or coalesce(is_development, false)
    or user_id = (select auth.uid())
  )
  with check (
    not (select public.is_demo_account())
    or coalesce(is_development, false)
    or user_id = (select auth.uid())
  );

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('billing_customers', 'profile_id'), ('teacher_settings', 'profile_id'),
      ('user_preferences', 'profile_id'), ('chord_quiz_attempts', 'student_id'),
      ('chord_srs', 'student_id'), ('practice_sessions', 'student_id'),
      ('song_requests', 'student_id'), ('song_status_history', 'student_id'),
      ('student_feature_access', 'student_id'), ('student_repertoire', 'student_id'),
      ('student_skills', 'student_id'), ('theoretical_course_access', 'profile_id')
    ) as v(tbl, col)
  loop
    execute format('drop policy if exists demo_people_only on public.%I', r.tbl);
    execute format(
      'create policy demo_people_only on public.%1$I as restrictive for all to authenticated '
      'using (not (select public.is_demo_account()) or public.is_demo_profile(%2$I)) '
      'with check (not (select public.is_demo_account()) or public.is_demo_profile(%2$I))',
      r.tbl, r.col);
  end loop;
end $$;

drop policy if exists skills_insert_admin_only on public.skills;
create policy skills_insert_admin_only on public.skills
  as restrictive for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists skills_update_admin_only on public.skills;
create policy skills_update_admin_only on public.skills
  as restrictive for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists skills_delete_admin_only on public.skills;
create policy skills_delete_admin_only on public.skills
  as restrictive for delete to authenticated
  using ((select public.is_admin()));
