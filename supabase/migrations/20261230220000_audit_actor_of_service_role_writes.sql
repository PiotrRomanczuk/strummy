-- audit_log: name the person behind a write the app makes with the service role (OpenProject #4315).
--
-- The audit triggers took the actor from the session (current_profile_id()). A service-role request has no
-- session, so a user added, invited or deactivated by an admin was recorded as done by "system". The app's
-- admin client now sends the profile id of the caller it has already checked, in the request header
-- x-strummy-actor (lib/supabase/admin.ts), and the triggers read it here.
--
-- The header counts ONLY for the service role: a browser or an API client can send any header, but it does
-- not hold that key. A session, when there is one, always wins. An id that is no profile gives no actor
-- (audit_log.actor_id is a foreign key: a bad value would otherwise refuse the write itself).
--
-- Safe to re-run. Code that sends no header is recorded exactly as before.

create or replace function public.audit_actor_id()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(
    public.current_profile_id(),
    (
      select p.id
        from (
          select nullif(current_setting('request.headers', true), '')::json ->> 'x-strummy-actor' as claimed
        ) h
        join public.profiles p
          on p.id = case
               when h.claimed ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then h.claimed::uuid
             end
       where auth.role() = 'service_role'
    )
  );
$$;

comment on function public.audit_actor_id() is
  'Who the audit triggers record: the session''s profile, else (service role only) the profile named in the x-strummy-actor request header, else null.';

revoke execute on function public.audit_actor_id() from public, anon, authenticated;
grant execute on function public.audit_actor_id() to service_role;

-- The five writers of audit_log, otherwise unchanged. CREATE OR REPLACE keeps their grants.
do $$
declare
  v_function regprocedure;
begin
  foreach v_function in array array[
    'public.audit_log_changes(public.audit_entity, uuid, public.audit_action, jsonb, jsonb)',
    'public.tr_audit_assignments()',
    'public.tr_audit_lessons()',
    'public.tr_audit_profiles()',
    'public.tr_audit_song_progress()'
  ]::regprocedure[] loop
    execute replace(
      pg_get_functiondef(v_function), 'public.current_profile_id()', 'public.audit_actor_id()'
    );
  end loop;
end;
$$;
