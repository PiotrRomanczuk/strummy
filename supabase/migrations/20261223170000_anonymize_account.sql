-- anonymize_account(): carry out a student's account-deletion request as an
-- anonymisation (OpenProject #1882, owner decisions D1-D4 of 2026-12-23).
--
-- What it does, in one transaction:
--   * the profile keeps its id and the numbers (rate, billing cycle, level),
--     loses every identifying field and its login: full_name becomes
--     'Usunięty użytkownik', e-mail 'deleted-<id>@anonymized.invalid';
--   * lessons, purchases, credit entries, links, repertoire and progress stay
--     with their numbers and dates; free text about the person goes;
--   * lesson notes, lesson summaries, transcripts and lesson-song notes are
--     KEPT as a knowledge base (D2): the person's names, e-mails and phone are
--     replaced inside them with [uczeń] / [rodzic] (rules at
--     anonymize_name_pattern / anonymize_phone_pattern below);
--   * data only about this person with no accounting value (AI chats, AI
--     generations about their lessons, notifications, preferences, roles,
--     private notes, quiz and SRS state, integrations, keys) is deleted;
--   * the triggers on profiles/lessons/assignments/lesson_songs write copies of
--     the old values to audit_log and lesson_history while this runs, so the
--     copies are emptied at the END (D3): audit rows stay (who/when/what) with
--     changes/metadata '{}', history rows stay with '{}', user_history rows of
--     the profile are deleted.
--
-- Refuses (SQLSTATE P0001, message 'anonymize_account: <reason>'):
-- profile_not_found, teacher_or_admin (D4), not_a_student, no_deletion_request,
-- grace_period_not_over, invalid_grace_days. A second call on an anonymised
-- profile changes nothing and returns status 'already_anonymized'.
--
-- Who may call it (D1): service_role only. It has no caller yet; an admin
-- action runs it by hand after the term (next PR).
--
-- The auth account is deleted HERE, not by the caller through
-- auth.admin.deleteUser:
--   * profiles.user_id references auth.users ON DELETE CASCADE, so the profile
--     must be detached (user_id = null, is_shadow = true) before the account
--     goes. In one function both steps commit or neither does; with a second
--     call from the server, a failure between the two would leave a profile
--     without its data but with a working login, or the reverse;
--   * auth.admin.deleteUser writes a 'user_deleted' entry with the e-mail to
--     auth.audit_log_entries, i.e. a new copy of the data being removed.
-- The delete cascades to identities, sessions, refresh tokens, MFA factors,
-- api_keys, user_integrations and webhook_subscriptions (FKs to auth.users).
--
-- A profile without an auth account (a shadow student made by the teacher,
-- request recorded by an admin) is anonymised the same way; the auth step is
-- skipped and auth_user_deleted is false in the result.
--
-- No session_replication_role: it would switch off FK cascades as well.
-- Every trigger that fires was checked: profiles_guard_self_update restricts
-- only current_user = 'authenticated' (this function runs as its owner),
-- teacher_student_links_guard_update and lessons_guard_pair_change pass when
-- there is no signed-in profile, notes = null makes profiles_move_private_notes
-- a no-op, tr_profiles_notify_welcome needs onboarding_completed to flip.
--
-- Additive: new functions only. The DML lives inside function bodies.

-- ---------------------------------------------------------------------------
-- Replacement rules
-- ---------------------------------------------------------------------------

-- A name or e-mail as a case-insensitive, whole-word regex. Terms shorter than
-- 3 characters return null and are not replaced: 'Al' or 'Jo' would mangle
-- ordinary words. Regex metacharacters are escaped (every character that is
-- not a letter, digit or space gets a backslash, which ARE reads as a literal);
-- a run of spaces matches any run of whitespace. "Whole word" means the match
-- has no letter, digit or underscore on either side, so 'Ola' is not replaced
-- inside 'Olaf' or 'kolano'. Letters include Polish ones (ICU locale).
create or replace function public.anonymize_name_pattern(p_term text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select case
    when p_term is null or char_length(btrim(p_term)) < 3 then null
    else '(?<![[:alnum:]_])'
      || regexp_replace(
           regexp_replace(btrim(p_term), '([^[:alnum:][:space:]])', '\\\1', 'g'),
           '[[:space:]]+', '[[:space:]]+', 'g')
      || '(?![[:alnum:]_])'
  end
$$;

-- A phone number in any common spelling: its last 9 digits (the national
-- number) with optional spaces, dots, dashes or brackets between them, after
-- an optional country code written with '+' or '00' ('+48 ', '0048'). Fewer
-- than 7 digits: null.
create or replace function public.anonymize_phone_pattern(p_phone text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  with d as (select right(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), 9) as digits)
  select case
    when char_length(d.digits) < 7 then null
    else '(?<![[:digit:]])((\+|00)[[:digit:]]{1,3}[[:space:].()-]*)?'
      || array_to_string(regexp_split_to_array(d.digits, ''), '[[:space:].()-]*')
      || '(?![[:digit:]])'
  end
  from d
$$;

-- Apply the patterns in order (longest term first, built by the caller).
create or replace function public.anonymize_scrub_text(
  p_text text, p_patterns text[], p_replacements text[]
)
returns text
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_out text := p_text;
  i int;
begin
  if v_out is null or p_patterns is null then
    return v_out;
  end if;
  for i in 1 .. coalesce(array_length(p_patterns, 1), 0) loop
    -- A null pattern (a term too short to replace) would turn the text null.
    if p_patterns[i] is not null then
      v_out := regexp_replace(v_out, p_patterns[i], p_replacements[i], 'gi');
    end if;
  end loop;
  return v_out;
end;
$$;

-- The same for every string value inside a jsonb document; keys and the
-- structure are left as they are, so the result is always valid jsonb.
create or replace function public.anonymize_scrub_jsonb(
  p_value jsonb, p_patterns text[], p_replacements text[]
)
returns jsonb
language plpgsql
immutable
set search_path = pg_catalog
as $$
begin
  case jsonb_typeof(p_value)
    when 'string' then
      return to_jsonb(public.anonymize_scrub_text(p_value #>> '{}', p_patterns, p_replacements));
    when 'object' then
      return coalesce(
        (select jsonb_object_agg(e.key, public.anonymize_scrub_jsonb(e.value, p_patterns, p_replacements))
         from jsonb_each(p_value) e),
        '{}'::jsonb);
    when 'array' then
      return coalesce(
        (select jsonb_agg(public.anonymize_scrub_jsonb(e.value, p_patterns, p_replacements) order by e.ord)
         from jsonb_array_elements(p_value) with ordinality e(value, ord)),
        '[]'::jsonb);
    else
      return p_value;
  end case;
end;
$$;

-- ---------------------------------------------------------------------------
-- The function
-- ---------------------------------------------------------------------------

create or replace function public.anonymize_account(
  p_profile_id uuid,
  p_grace_days int default 30
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v profiles%rowtype;
  v_marker text := 'deleted-' || p_profile_id || '@anonymized.invalid';
  v_auth uuid;
  v_emails text[];
  v_pat text[];
  v_rep text[];
  v_phone text;
  v_lessons uuid[];
  v_assignments uuid[];
  v_lesson_songs uuid[];
  v_entities uuid[];
  v_counts jsonb := '{}'::jsonb;
  n int;
begin
  if p_grace_days is null or p_grace_days < 0 then
    raise exception 'anonymize_account: invalid_grace_days' using errcode = 'P0001';
  end if;

  select * into v from profiles where id = p_profile_id for update;
  if not found then
    raise exception 'anonymize_account: profile_not_found' using errcode = 'P0001';
  end if;
  if v.is_admin or v.is_teacher or exists (
    select 1 from user_roles r where r.profile_id = v.id and r.role in ('admin', 'teacher')
  ) then
    raise exception 'anonymize_account: teacher_or_admin' using errcode = 'P0001';
  end if;
  if not v.is_student then
    raise exception 'anonymize_account: not_a_student' using errcode = 'P0001';
  end if;
  if v.email::text = v_marker then
    return jsonb_build_object('profile_id', v.id, 'status', 'already_anonymized',
                              'changed', false, 'counts', '{}'::jsonb);
  end if;
  if v.deletion_requested_at is null then
    raise exception 'anonymize_account: no_deletion_request' using errcode = 'P0001';
  end if;
  if v.deletion_requested_at > now() - make_interval(days => p_grace_days) then
    raise exception 'anonymize_account: grace_period_not_over' using errcode = 'P0001';
  end if;

  v_auth := v.user_id;
  -- The person's own addresses only: a parent may have an account of their
  -- own under parent_email, and its sign-in records are not this person's.
  v_emails := array_remove(array[lower(v.email::text), lower(v.invite_email)], null);

  -- Terms -> patterns, longest term first so a full name or an e-mail is
  -- replaced before its parts. The same term for student and parent (a shared
  -- surname) counts as the student's.
  with raw(term, repl, prio) as (
    select t, '[uczeń]', 1 from unnest(array[
      v.full_name, v.first_name, v.last_name, concat_ws(' ', v.first_name, v.last_name),
      v.email::text, v.invite_email]) t
    union all
    select t, '[uczeń]', 1 from regexp_split_to_table(coalesce(v.full_name, ''), '[[:space:]-]+') t
    union all
    select t, '[rodzic]', 2 from unnest(array[v.parent_name, v.parent_email]) t
    union all
    select t, '[rodzic]', 2 from regexp_split_to_table(coalesce(v.parent_name, ''), '[[:space:]-]+') t
  ), terms as (
    select distinct on (lower(btrim(term))) btrim(term) as term, repl
    from raw
    where public.anonymize_name_pattern(term) is not null
    order by lower(btrim(term)), prio
  )
  select array_agg(public.anonymize_name_pattern(term) order by char_length(term) desc, term),
         array_agg(repl order by char_length(term) desc, term)
  into v_pat, v_rep
  from terms;

  v_phone := public.anonymize_phone_pattern(v.phone);
  if v_phone is not null then
    v_pat := array_prepend(v_phone, coalesce(v_pat, '{}'));
    v_rep := array_prepend('[uczeń]', coalesce(v_rep, '{}'));
  end if;

  v_lessons := array(select id from lessons where student_id = v.id);
  v_assignments := array(select id from assignments where student_id = v.id);
  v_lesson_songs := array(select id from lesson_songs where lesson_id = any(v_lessons));
  v_entities := array[v.id] || v_lessons || v_assignments || v_lesson_songs;


  -- Kept, with free text anonymised in place (D2).
  update lessons set
    title = 'Lekcja',
    notes = anonymize_scrub_text(notes, v_pat, v_rep),
    summary = anonymize_scrub_text(summary, v_pat, v_rep)
  where id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lessons', n);

  update lesson_transcripts set
    body = anonymize_scrub_text(body, v_pat, v_rep),
    summary = anonymize_scrub_text(summary, v_pat, v_rep),
    draft = anonymize_scrub_jsonb(draft, v_pat, v_rep),
    share_link = null, external_id = null, draft_error = null
  where lesson_id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_transcripts', n);

  update lesson_songs set notes = anonymize_scrub_text(notes, v_pat, v_rep)
  where id = any(v_lesson_songs) and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_songs', n);

  -- Kept, free text about the person removed.
  update assignments set title = 'Zadanie', description = null, chord_drill_result = null
  where id = any(v_assignments);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('assignments', n);

  -- Accounting records stay whole except the description (NOT NULL column,
  -- so a neutral 'Pakiet'); an inFakt error message may quote the buyer.
  update package_purchases set
    description = 'Pakiet',
    invoice_error = anonymize_scrub_text(invoice_error, v_pat, v_rep)
  where student_id = v.id or payer_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('package_purchases', n);

  update lesson_credit_entries set note = null where student_id = v.id and note is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_credit_entries', n);

  update teacher_student_links set ended_at = now() where student_id = v.id and ended_at is null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('teacher_student_links', n);

  update practice_sessions set notes = null where student_id = v.id and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('practice_sessions', n);

  update song_status_history set notes = null where student_id = v.id and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('song_status_history', n);

  update student_skills set notes = null where student_id = v.id and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('student_skills', n);

  update student_repertoire set student_notes = null, teacher_notes = null, goal_text = null
  where student_id = v.id
    and (student_notes is not null or teacher_notes is not null or goal_text is not null);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('student_repertoire', n);

  update song_requests set notes = null, review_notes = null, url = null
  where student_id = v.id and (notes is not null or review_notes is not null or url is not null);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('song_requests', n);

  -- Notifications other people received about this person's lessons and
  -- assignments: kept, text anonymised.
  update in_app_notifications set
    title = anonymize_scrub_text(title, v_pat, v_rep),
    body = anonymize_scrub_text(body, v_pat, v_rep)
  where profile_id <> v.id and entity_id = any(v_entities::text[]);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('in_app_notifications_others', n);

  update notification_log set
    subject = anonymize_scrub_text(subject, v_pat, v_rep),
    template_data = anonymize_scrub_jsonb(template_data, v_pat, v_rep)
  where recipient_profile_id <> v.id and entity_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_log_others', n);

  update notification_queue set template_data = anonymize_scrub_jsonb(template_data, v_pat, v_rep)
  where recipient_profile_id <> v.id and entity_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_queue_others', n);

  -- Deleted: only this person's, no accounting value.
  delete from ai_conversations
  where profile_id = v.id or context_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_conversations', n);
  delete from ai_generations where profile_id = v.id or context_entity_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_generations', n);
  delete from ai_workflow_runs where lesson_id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_workflow_runs', n);
  delete from sync_conflicts where lesson_id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('sync_conflicts', n);
  delete from ai_usage_stats where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_usage_stats', n);
  delete from agent_execution_logs where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('agent_execution_logs', n);
  delete from in_app_notifications where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('in_app_notifications', n);
  delete from notification_log where recipient_profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_log', n);
  delete from notification_queue where recipient_profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_queue', n);
  delete from notification_preferences where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_preferences', n);
  delete from user_preferences where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('user_preferences', n);
  delete from user_roles where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('user_roles', n);
  delete from student_private_notes where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('student_private_notes', n);
  delete from student_feature_access where student_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('student_feature_access', n);
  delete from chord_srs where student_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('chord_srs', n);
  delete from chord_quiz_attempts where student_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('chord_quiz_attempts', n);
  delete from fretboard_presets where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('fretboard_presets', n);
  delete from task_management where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('task_management', n);
  delete from theoretical_course_access where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('theoretical_course_access', n);
  delete from theoretical_lesson_progress where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('theoretical_lesson_progress', n);
  delete from theoretical_lesson_questions where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('theoretical_lesson_questions', n);

  update system_logs set profile_id = null where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('system_logs', n);

  -- The profile: detached from its login BEFORE the auth account goes.
  update profiles set
    email = v_marker,
    full_name = 'Usunięty użytkownik',
    first_name = null, last_name = null, parent_name = null, phone = null,
    avatar_url = null, invite_email = null, parent_email = null, notes = null,
    parent_id = null,
    failed_login_attempts = 0, locked_until = null,
    is_active = false, deleted_at = now(),
    user_id = null, is_shadow = true
  where id = v.id;

  n := 0;
  if v_auth is not null then
    delete from api_keys where user_id = v_auth;
    delete from user_integrations where user_id = v_auth;
    delete from webhook_subscriptions where user_id = v_auth;
    delete from auth.users where id = v_auth;
    get diagnostics n = row_count;
  end if;
  v_counts := v_counts || jsonb_build_object('auth_users', n);

  delete from auth_events
  where (v_auth is not null and user_id = v_auth) or lower(user_email) = any(v_emails);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('auth_events', n);

  -- GoTrue's own log: the account id as actor or subject, or the address.
  -- A text search, not ->> on every row: the table is large and json, and
  -- the call must finish inside PostgREST's statement timeout.
  delete from auth.audit_log_entries a
  where (v_auth is not null and strpos(a.payload::text, v_auth::text) > 0)
     or exists (select 1 from unnest(v_emails) e where strpos(lower(a.payload::text), e) > 0);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('auth_audit_log_entries', n);

  -- Copies written by the triggers, this call's included (D3). Last.
  update lesson_history set previous_data = '{}'::jsonb, new_data = '{}'::jsonb, notes = null
  where lesson_id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_history', n);

  update assignment_history set previous_data = '{}'::jsonb, new_data = '{}'::jsonb, notes = null
  where assignment_id = any(v_assignments);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('assignment_history', n);

  -- By entity, through ix_audit_log_entity. Rows of other entities that
  -- quote the person are not searched for: a scan of every partition does not
  -- fit PostgREST's statement timeout, and the audit triggers record only
  -- these four entity types for rows of this person.
  update audit_log set changes = '{}'::jsonb, metadata = '{}'::jsonb
  where (entity_type = 'profile' and entity_id = v.id)
     or (entity_type = 'lesson' and entity_id = any(v_lessons))
     or (entity_type = 'assignment' and entity_id = any(v_assignments))
     or (entity_type = 'song_progress' and entity_id = any(v_lesson_songs));
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('audit_log', n);

  delete from user_history where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('user_history', n);

  return jsonb_build_object(
    'profile_id', v.id,
    'status', 'anonymized',
    'changed', true,
    'auth_user_deleted', (v_counts ->> 'auth_users')::int > 0,
    'counts', v_counts
  );
end;
$$;

revoke all on function public.anonymize_name_pattern(text) from public, anon, authenticated;
revoke all on function public.anonymize_phone_pattern(text) from public, anon, authenticated;
revoke all on function public.anonymize_scrub_text(text, text[], text[]) from public, anon, authenticated;
revoke all on function public.anonymize_scrub_jsonb(jsonb, text[], text[]) from public, anon, authenticated;
revoke all on function public.anonymize_account(uuid, int) from public, anon, authenticated;
grant execute on function public.anonymize_account(uuid, int) to service_role;

comment on function public.anonymize_account(uuid, int) is
  'Carries out a student''s account-deletion request as an anonymisation after p_grace_days. service_role only. See migration 20261223150000.';
