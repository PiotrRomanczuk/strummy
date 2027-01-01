-- anonymize_account(): carry out a student's account-deletion request as an
-- anonymisation (OpenProject #1882, owner decisions D1-D4 and the follow-up
-- decisions of 2026-12-23).
--
-- What it does, in one transaction:
--   * the profile keeps its id and the numbers (rate, billing cycle, level),
--     loses every identifying field, its login and its parent link:
--     full_name becomes 'Usunięty użytkownik', e-mail
--     'deleted-<id>@anonymized.invalid', parent_id null;
--   * the student's future scheduled lessons are CANCELLED (count returned);
--   * lessons, purchases, credit entries, links, repertoire and progress stay
--     with their numbers and dates;
--   * free text written about the person is KEPT as a knowledge base, with the
--     person's names, e-mails and phone replaced by [uczeń] and the parent's by
--     [rodzic] (rules at anonymize_name_pattern / anonymize_phone_pattern):
--     lesson titles, notes and summaries, transcripts, lesson-song notes,
--     assignment titles, descriptions and checklists, the teacher's notes on
--     repertoire and song requests, credit-entry notes, purchase descriptions
--     (a purchase where the person is only the payer: only the person's own
--     terms), theory-course questions and the teacher's answers, the
--     teacher's AI chats, generations and workflow runs about this student,
--     files attached to the student's lessons and assignments, and other
--     people's delivered notifications about this student;
--   * other people's PENDING queued e-mails about this student are set to
--     'cancelled', so nothing is sent about them afterwards;
--   * data only about this person with no accounting value is deleted: their
--     own AI chats and generations, notifications, preferences, roles, private
--     notes, quiz and SRS state, theory-course access and progress,
--     integrations, keys, system log rows, auth events, files attached to the
--     profile itself, and the auth server's own log entries of the account;
--   * the triggers on profiles/lessons/assignments/lesson_songs write copies of
--     the old values to audit_log and *_history while this runs, so the copies
--     are emptied at the END (D3): audit rows stay (who/when/what) with
--     changes/metadata '{}', history rows stay with '{}', user_history rows of
--     the profile are deleted.
--
-- The result lists the copies that live OUTSIDE this database and that the
-- admin removes by hand (external_copies): the avatar URL, Google Calendar
-- event ids and Cal.com booking ids of the lessons, the inFakt client id,
-- transcript ids at the recording provider and Google Drive ids of the
-- profile's own files.
--
-- Refuses (SQLSTATE P0001, message 'anonymize_account: <reason>'):
-- profile_not_found, teacher_or_admin (D4, flags or user_roles), not_a_student,
-- is_parent (the profile is a parent: is_parent, or another profile points at
-- it through parent_id; handled by hand), no_deletion_request,
-- grace_period_not_over (the term is fixed at 30 days). A second call on an
-- anonymised profile changes nothing and returns status 'already_anonymized'.
--
-- Who may call it (D1): service_role only. It has no caller yet; an admin
-- action runs it by hand after the term (next PR).
--
-- The auth account is deleted HERE, not by the caller through
-- auth.admin.deleteUser:
--   * profiles.user_id references auth.users ON DELETE CASCADE, so the profile
--     must be detached (user_id = null, is_shadow = true) before the account
--     goes. In one function both steps commit or neither does;
--   * auth.admin.deleteUser writes a 'user_deleted' entry with the e-mail to
--     auth.audit_log_entries, i.e. a new copy of the data being removed.
-- The delete cascades to identities, sessions, refresh tokens, MFA factors,
-- api_keys, user_integrations and webhook_subscriptions (FKs to auth.users).
--
-- An address is the person's only when no other profile and no other auth
-- account holds it: a student's invite_email may be the parent's address, and
-- nothing of the parent's is deleted by address.
--
-- A profile without an auth account (a shadow student made by the teacher,
-- request recorded by an admin) is anonymised the same way; the auth step is
-- skipped and auth_user_deleted is false in the result.
--
-- No session_replication_role: it would switch off FK cascades as well.
-- Triggers that fire: profiles_guard_self_update restricts only
-- current_user = 'authenticated' (this function runs as its owner);
-- teacher_student_links_guard_update and any lesson guard keyed to the
-- signed-in user pass for service_role; notes = null makes
-- profiles_move_private_notes a no-op; tr_profiles_notify_welcome needs
-- onboarding_completed to flip. Cancelling a lesson fires
-- tr_notify_lesson_cancelled, which writes one in-app row for the STUDENT
-- (no e-mail); that row is deleted later in the same call with the
-- student's other notifications.
--
-- Sign-up: an anonymised profile can never be claimed by a new account.
-- hook_before_user_created and handle_new_user skip profiles with deleted_at
-- and profiles carrying the anonymisation address (redefined below, otherwise
-- unchanged). The address alone is enough: the trigger
-- profiles_anonymized_stays_closed refuses every update that would reopen
-- such a profile (clearing deleted_at, setting user_id or invite_email,
-- changing the address), so an admin "reactivate" cannot undo it either.
--
-- Additive: new functions and redefinitions only. The DML lives inside
-- function bodies.

-- ---------------------------------------------------------------------------
-- Replacement rules
-- ---------------------------------------------------------------------------

-- A name or e-mail as a case-insensitive, whole-word regex. Terms shorter than
-- 3 characters return null and are not replaced: 'Al' or 'Jo' would mangle
-- ordinary words. Regex metacharacters are escaped (every character that is
-- not a letter, digit or space gets a backslash, which ARE reads as a literal);
-- a run of spaces matches any run of whitespace. "Whole word" means the match
-- has no letter, digit or underscore on either side, so 'Ola' is not replaced
-- inside 'Olaf', 'kolano' or 'żOla'. Letters include Polish ones (ICU locale).
-- A name that is also an ordinary word ('Kostka') is replaced as that word
-- too: the function cannot tell the meaning, and replacing too much is the
-- safe side.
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

-- The terms of one call as two parallel arrays (pattern, replacement): the
-- person's own terms become [uczeń], the parent's [rodzic]; names are also
-- split into their words. Longest term first, so a full name or an e-mail is
-- replaced before its parts; the phone goes first of all. The same term for
-- both (a shared surname) counts as the person's.
create or replace function public.anonymize_patterns(
  p_own text[], p_parent text[], p_phone text,
  out patterns text[], out replacements text[]
)
language sql
immutable
set search_path = pg_catalog
as $$
  with raw(term, repl, prio) as (
    select t, '[uczeń]', 1 from unnest(coalesce(p_own, '{}')) t
    union all
    select w, '[uczeń]', 1 from unnest(coalesce(p_own, '{}')) t,
      regexp_split_to_table(t, '[[:space:]-]+') w where strpos(t, '@') = 0
    union all
    select t, '[rodzic]', 2 from unnest(coalesce(p_parent, '{}')) t
    union all
    select w, '[rodzic]', 2 from unnest(coalesce(p_parent, '{}')) t,
      regexp_split_to_table(t, '[[:space:]-]+') w where strpos(t, '@') = 0
  ), terms as (
    select distinct on (lower(btrim(term))) btrim(term) as term, repl
    from raw
    where public.anonymize_name_pattern(term) is not null
    order by lower(btrim(term)), prio
  ), phone as (
    select public.anonymize_phone_pattern(p_phone) as pat
  )
  select
    array_remove(array[(select pat from phone)], null)
      || coalesce((select array_agg(public.anonymize_name_pattern(term) order by char_length(term) desc, term) from terms), '{}'),
    case when (select pat from phone) is null then '{}'::text[] else array['[uczeń]'] end
      || coalesce((select array_agg(repl order by char_length(term) desc, term) from terms), '{}')
$$;

-- Apply the patterns in order.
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
-- An anonymised profile stays closed.
-- ---------------------------------------------------------------------------

-- The address anonymize_account writes, and the test for it. One definition,
-- used by the function, the trigger and both sign-up functions.
create or replace function public.anonymized_profile_email(p_profile_id uuid)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select 'deleted-' || p_profile_id::text || '@anonymized.invalid'
$$;

create or replace function public.is_anonymized_profile_email(p_email text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select coalesce(lower(p_email) ~ '^deleted-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@anonymized\.invalid$', false)
$$;

-- Refuses every update that would let anyone sign in to an anonymised
-- profile again. Names, flags and the numbers may still change; deleting the
-- row is not affected (BEFORE UPDATE only). SECURITY DEFINER so the helper is
-- callable whoever updates profiles; it reads nothing but OLD and NEW.
create or replace function public.profiles_anonymized_stays_closed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_anonymized_profile_email(old.email::text)
     and (new.deleted_at is null
          or new.user_id is not null
          or new.invite_email is not null
          or new.email is distinct from old.email) then
    raise exception 'profile_anonymized: an anonymised profile cannot be reopened'
      using errcode = 'AN409';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_anonymized_stays_closed on public.profiles;
create trigger trg_profiles_anonymized_stays_closed
  before update on public.profiles
  for each row execute function public.profiles_anonymized_stays_closed();

revoke all on function public.anonymized_profile_email(uuid) from public, anon, authenticated;
revoke all on function public.is_anonymized_profile_email(text) from public, anon, authenticated;
revoke all on function public.profiles_anonymized_stays_closed() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sign-up never claims an anonymised (or otherwise deleted) profile.
-- ---------------------------------------------------------------------------

-- Same function as 20261222210000, plus `p.deleted_at is null` and the
-- anonymisation address.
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
  -- directly, not linked to an account yet and not deleted.
  if v_email <> '' and exists (
    select 1
      from public.profiles p
     where p.user_id is null
       and p.deleted_at is null
       and not public.is_anonymized_profile_email(p.email::text)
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

revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- Same function as 20261203131000, plus `deleted_at is null` and the
-- anonymisation address in every claim: (a), (b) and the unique-violation
-- fallback of (c). An account created for
-- the address of a deleted profile (only possible through
-- auth.admin.createUser, which skips the hook) then fails on the unique
-- e-mail instead of taking the profile over.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text := nullif(new.raw_user_meta_data ->> 'first_name', '');
  v_last  text := nullif(new.raw_user_meta_data ->> 'last_name', '');
  v_full  text := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''),
                           nullif(trim(concat_ws(' ',
                             nullif(new.raw_user_meta_data ->> 'first_name', ''),
                             nullif(new.raw_user_meta_data ->> 'last_name', ''))), ''));
begin
  -- (a) Claim the shadow profile invited under this email (any letter case).
  --     The profile id stays stable, so every FK survives. Names: fill only
  --     where null. Newest shadow wins if several match.
  update public.profiles p
     set user_id      = new.id,
         email        = new.email,
         is_shadow    = false,
         invite_email = null,
         first_name   = coalesce(p.first_name, v_first),
         last_name    = coalesce(p.last_name, v_last),
         full_name    = coalesce(p.full_name, v_full)
   where p.id = (select s.id from public.profiles s
                  where lower(s.invite_email) = lower(new.email)
                    and s.is_shadow and s.user_id is null
                    and s.deleted_at is null
                    and not public.is_anonymized_profile_email(s.email::text)
                  order by s.created_at desc limit 1);
  if found then return new; end if;

  -- (b) Claim an unlinked profile that already carries this email directly
  --     (citext ignores case).
  update public.profiles p
     set user_id      = new.id,
         is_shadow    = false,
         invite_email = null,
         first_name   = coalesce(p.first_name, v_first),
         last_name    = coalesce(p.last_name, v_last),
         full_name    = coalesce(p.full_name, v_full)
   where p.email = new.email and p.user_id is null and p.deleted_at is null
     and not public.is_anonymized_profile_email(p.email::text);
  if found then return new; end if;

  -- (c) Nothing to claim: mint a fresh profile.
  begin
    insert into public.profiles (user_id, email, first_name, last_name, full_name)
    values (new.id, new.email, v_first, v_last, v_full)
    on conflict (user_id) do nothing;
  exception when unique_violation then
    update public.profiles p
       set user_id      = new.id,
           is_shadow    = false,
           invite_email = null,
           first_name   = coalesce(p.first_name, v_first),
           last_name    = coalesce(p.last_name, v_last),
           full_name    = coalesce(p.full_name, v_full)
     where p.email = new.email and p.user_id is null and p.deleted_at is null
     and not public.is_anonymized_profile_email(p.email::text);
    if not found then raise; end if;
  end;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- The function
-- ---------------------------------------------------------------------------

-- The draft of this PR took a term argument; the term is fixed now.
drop function if exists public.anonymize_account(uuid, int);

create or replace function public.anonymize_account(p_profile_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  c_term constant interval := interval '30 days';
  v profiles%rowtype;
  v_marker text := public.anonymized_profile_email(p_profile_id);
  v_auth uuid;
  v_auth_since timestamptz;
  v_auth_email text;
  v_emails text[];
  v_parent_terms text[];
  v_pat text[];
  v_rep text[];
  v_own_pat text[];
  v_own_rep text[];
  v_lessons uuid[];
  v_future uuid[];
  v_assignments uuid[];
  v_lesson_songs uuid[];
  v_questions uuid[];
  v_requests uuid[];
  v_purchases uuid[];
  v_entities uuid[];
  v_others_ai uuid[];
  v_external jsonb;
  v_counts jsonb := '{}'::jsonb;
  n int;
begin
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
  if v.is_parent or exists (select 1 from profiles c where c.parent_id = v.id) then
    raise exception 'anonymize_account: is_parent' using errcode = 'P0001';
  end if;
  if v.deletion_requested_at is null then
    raise exception 'anonymize_account: no_deletion_request' using errcode = 'P0001';
  end if;
  if v.deletion_requested_at > now() - c_term then
    raise exception 'anonymize_account: grace_period_not_over' using errcode = 'P0001';
  end if;

  v_auth := v.user_id;
  select u.created_at, lower(btrim(u.email)) into v_auth_since, v_auth_email
  from auth.users u where u.id = v_auth;

  -- The person's own addresses (the profile's, the invite address and the
  -- auth account's current one, which differs after an address change): held
  -- by no other profile and no other auth account (an invite_email may be the
  -- parent's).
  v_emails := array(
    select distinct e
    from unnest(array[lower(v.email::text), lower(btrim(v.invite_email)), v_auth_email]) e
    where e is not null and e <> ''
      and not exists (select 1 from profiles o
                      where o.id <> v.id and (lower(o.email::text) = e or lower(o.invite_email) = e))
      and not exists (select 1 from auth.users u
                      where u.id is distinct from v_auth and lower(u.email) = e)
  );

  -- The parent: the names and address typed on the student's profile, and
  -- the parent's own profile if one is linked (its rows are not touched; its
  -- name is only replaced inside this student's records).
  v_parent_terms := array[v.parent_name, v.parent_email]
    || coalesce((select array[p.full_name, p.email::text] from profiles p where p.id = v.parent_id), '{}');

  select patterns, replacements into v_pat, v_rep
  from anonymize_patterns(
    array[v.full_name, v.first_name, v.last_name, concat_ws(' ', v.first_name, v.last_name)] || v_emails,
    v_parent_terms, v.phone);
  select patterns, replacements into v_own_pat, v_own_rep
  from anonymize_patterns(
    array[v.full_name, v.first_name, v.last_name, concat_ws(' ', v.first_name, v.last_name)] || v_emails,
    '{}', v.phone);

  v_lessons := array(select id from lessons where student_id = v.id);
  v_future := array(select id from lessons
                    where student_id = v.id and status = 'SCHEDULED'
                      and scheduled_at > now() and deleted_at is null);
  v_assignments := array(select id from assignments where student_id = v.id);
  v_lesson_songs := array(select id from lesson_songs where lesson_id = any(v_lessons));
  v_questions := array(select id from theoretical_lesson_questions where profile_id = v.id);
  v_requests := array(select id from song_requests where student_id = v.id);
  -- Only the person's own purchases: one they merely paid for is about
  -- another student, so its notifications, e-mails and AI chats are not
  -- this person's (the payer's terms in its text are replaced below).
  v_purchases := array(select id from package_purchases where student_id = v.id);
  v_entities := array[v.id] || v_lessons || v_assignments || v_lesson_songs
                || v_questions || v_requests || v_purchases;

  -- Copies outside this database, for the admin's checklist. Read before the
  -- rows that hold the handles change.
  v_external := jsonb_build_object(
    'avatar_url', v.avatar_url,
    'calendar_event_ids', coalesce((select jsonb_agg(distinct l.google_event_id) from lessons l
                                    where l.id = any(v_lessons) and l.google_event_id is not null), '[]'),
    'calcom_booking_ids', coalesce((select jsonb_agg(distinct l.calcom_booking_id) from lessons l
                                    where l.id = any(v_lessons) and l.calcom_booking_id is not null), '[]'),
    'infakt_client_id', (select b.infakt_client_id from billing_customers b where b.profile_id = v.id),
    'transcript_external_ids', coalesce((select jsonb_agg(t.external_id) from lesson_transcripts t
                                         where t.lesson_id = any(v_lessons) and t.external_id is not null), '[]'),
    'drive_file_ids', coalesce((select jsonb_agg(f.google_drive_file_id) from drive_files f
                                where f.entity_type = 'profile' and f.entity_id = v.id), '[]')
  );

  -- Future lessons are cancelled (fires tr_notify_lesson_cancelled: one
  -- in-app row for the student, deleted below; no e-mail).
  update lessons set status = 'CANCELLED' where id = any(v_future);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lessons_cancelled', n);

  -- Kept, with free text anonymised in place (D2).
  update lessons set
    title = anonymize_scrub_text(title, v_pat, v_rep),
    notes = anonymize_scrub_text(notes, v_pat, v_rep),
    summary = anonymize_scrub_text(summary, v_pat, v_rep)
  where id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lessons', n);

  update lesson_transcripts set
    body = left(anonymize_scrub_text(body, v_pat, v_rep), 100000),
    summary = left(anonymize_scrub_text(summary, v_pat, v_rep), 20000),
    draft = anonymize_scrub_jsonb(draft, v_pat, v_rep),
    share_link = null, external_id = null, draft_error = null
  where lesson_id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_transcripts', n);

  update lesson_songs set notes = anonymize_scrub_text(notes, v_pat, v_rep)
  where id = any(v_lesson_songs) and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_songs', n);

  update assignments set
    title = anonymize_scrub_text(title, v_pat, v_rep),
    description = anonymize_scrub_text(description, v_pat, v_rep),
    checklist = anonymize_scrub_jsonb(checklist, v_pat, v_rep),
    chord_drill_result = null
  where id = any(v_assignments);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('assignments', n);

  -- Accounting records stay whole except the text. A purchase of another
  -- student that this person only paid for loses only this person's terms.
  update package_purchases set
    description = anonymize_scrub_text(description, v_pat, v_rep),
    invoice_error = anonymize_scrub_text(invoice_error, v_pat, v_rep)
  where student_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('package_purchases', n);
  update package_purchases set
    description = anonymize_scrub_text(description, v_own_pat, v_own_rep),
    invoice_error = anonymize_scrub_text(invoice_error, v_own_pat, v_own_rep)
  where payer_id = v.id and student_id <> v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('package_purchases_as_payer', n);

  update lesson_credit_entries set note = anonymize_scrub_text(note, v_pat, v_rep)
  where student_id = v.id and note is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('lesson_credit_entries', n);

  update teacher_student_links set ended_at = now() where student_id = v.id and ended_at is null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('teacher_student_links', n);

  -- The person's own words: removed.
  update practice_sessions set notes = null where student_id = v.id and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('practice_sessions', n);

  update song_status_history set notes = null where student_id = v.id and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('song_status_history', n);

  update student_skills set notes = null where student_id = v.id and notes is not null;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('student_skills', n);

  -- The person's notes and goal go; the teacher's notes stay, anonymised.
  update student_repertoire set
    student_notes = null, goal_text = null,
    teacher_notes = anonymize_scrub_text(teacher_notes, v_pat, v_rep)
  where student_id = v.id
    and (student_notes is not null or teacher_notes is not null or goal_text is not null);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('student_repertoire', n);

  update song_requests set
    notes = null, url = null,
    review_notes = anonymize_scrub_text(review_notes, v_pat, v_rep)
  where id = any(v_requests) and (notes is not null or review_notes is not null or url is not null);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('song_requests', n);

  -- Theory course: questions and the teacher's answers stay as a knowledge
  -- base. profile_id is NOT NULL (FK ON DELETE CASCADE), so the question keeps
  -- pointing at this profile, which is anonymous from here on.
  update theoretical_lesson_questions set
    body = left(anonymize_scrub_text(body, v_pat, v_rep), 2000),
    answer = left(anonymize_scrub_text(answer, v_pat, v_rep), 4000)
  where id = any(v_questions);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('theoretical_lesson_questions', n);

  -- Files: those of the student's lessons and assignments stay (recordings,
  -- sheets) with their names anonymised; those attached to the profile itself
  -- are deleted (their Drive ids are in external_copies).
  update drive_files set
    filename = anonymize_scrub_text(filename, v_pat, v_rep),
    title = anonymize_scrub_text(title, v_pat, v_rep),
    description = anonymize_scrub_text(description, v_pat, v_rep),
    metadata = anonymize_scrub_jsonb(metadata, v_pat, v_rep)
  where (entity_type = 'lesson' and entity_id = any(v_lessons))
     or (entity_type = 'assignment' and entity_id = any(v_assignments));
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('drive_files', n);
  delete from drive_files where entity_type = 'profile' and entity_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('drive_files_deleted', n);

  -- Notifications other people received about this person: kept, text
  -- anonymised; e-mails still waiting in the queue are cancelled.
  update in_app_notifications set
    title = anonymize_scrub_text(title, v_pat, v_rep),
    body = anonymize_scrub_text(body, v_pat, v_rep)
  where profile_id <> v.id and entity_id = any(v_entities::text[]);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('in_app_notifications_others', n);

  update notification_log set
    subject = anonymize_scrub_text(subject, v_pat, v_rep),
    template_data = anonymize_scrub_jsonb(template_data, v_pat, v_rep),
    error_message = anonymize_scrub_text(error_message, v_pat, v_rep)
  where recipient_profile_id <> v.id and entity_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_log_others', n);

  update notification_queue set status = 'cancelled'
  where recipient_profile_id <> v.id and entity_id = any(v_entities) and status = 'pending';
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_queue_cancelled', n);
  update notification_queue set template_data = anonymize_scrub_jsonb(template_data, v_pat, v_rep)
  where recipient_profile_id <> v.id and entity_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('notification_queue_others', n);

  -- The teacher's AI work about this student: kept, names replaced.
  v_others_ai := array(select id from ai_conversations
                       where profile_id <> v.id and context_id = any(v_entities));
  update ai_conversations set title = left(anonymize_scrub_text(title, v_pat, v_rep), 255)
  where id = any(v_others_ai);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_conversations_others', n);
  update ai_messages set content = anonymize_scrub_text(content, v_pat, v_rep)
  where conversation_id = any(v_others_ai);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_messages_others', n);
  update ai_generations set
    input_params = anonymize_scrub_jsonb(input_params, v_pat, v_rep),
    output_content = anonymize_scrub_text(output_content, v_pat, v_rep),
    error_message = anonymize_scrub_text(error_message, v_pat, v_rep)
  where profile_id <> v.id and context_entity_id = any(v_entities);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_generations_others', n);
  update ai_workflow_runs set
    input = anonymize_scrub_jsonb(input, v_pat, v_rep),
    step_results = anonymize_scrub_jsonb(step_results, v_pat, v_rep)
  where lesson_id = any(v_lessons);
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_workflow_runs', n);

  -- Deleted: only this person's, no accounting value.
  delete from ai_conversations where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_conversations', n);
  delete from ai_generations where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('ai_generations', n);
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

  -- Application log rows of the profile, while the link still exists.
  delete from system_logs where profile_id = v.id;
  get diagnostics n = row_count; v_counts := v_counts || jsonb_build_object('system_logs', n);

  -- Sign-in records: the account's (by auth id or, as written by some paths,
  -- by profile id) and the person's own addresses; where the person only
  -- acted on someone else's record, the actor is cleared. Not every stack
  -- has the table.
  n := 0;
  if to_regclass('public.auth_events') is not null then
    execute 'delete from public.auth_events
              where user_id = any($1) or lower(user_email) = any($2)'
      using array_remove(array[v_auth, v.id], null), v_emails;
    get diagnostics n = row_count;
    execute 'update public.auth_events set actor_id = null where actor_id = any($1)'
      using array_remove(array[v_auth, v.id], null);
  end if;
  v_counts := v_counts || jsonb_build_object('auth_events', n);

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

  -- The auth server's own log of the account: entries whose actor_id or
  -- traits.user_id is the account id, or whose actor_username or
  -- traits.user_email is one of the person's addresses, compared exactly.
  -- Entries that name them only in other fields are not deleted. The table
  -- belongs to the auth server and has no index but its key, so this reads
  -- the whole table; the created_at bound (the account's creation) and the
  -- text test on the quoted value only narrow the rows the JSON fields are
  -- compared on.
  n := 0;
  if v_auth is not null then
    delete from auth.audit_log_entries a
    where a.id in (
      select c.id
      from (
        select x.id, x.payload
        from auth.audit_log_entries x
        where x.created_at >= v_auth_since - interval '1 minute'
          and (strpos(x.payload::text, '"' || v_auth::text || '"') > 0
               or exists (select 1 from unnest(v_emails) e
                          where strpos(lower(x.payload::text), '"' || e || '"') > 0))
        offset 0
      ) c
      where c.payload ->> 'actor_id' = v_auth::text
         or c.payload -> 'traits' ->> 'user_id' = v_auth::text
         or lower(c.payload ->> 'actor_username') = any(v_emails)
         or lower(c.payload -> 'traits' ->> 'user_email') = any(v_emails)
    );
    get diagnostics n = row_count;
  end if;
  v_counts := v_counts || jsonb_build_object('auth_audit_log_entries', n);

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
    'lessons_cancelled', (v_counts ->> 'lessons_cancelled')::int,
    'counts', v_counts,
    'external_copies', v_external
  );
end;
$$;

revoke all on function public.anonymize_name_pattern(text) from public, anon, authenticated;
revoke all on function public.anonymize_phone_pattern(text) from public, anon, authenticated;
revoke all on function public.anonymize_patterns(text[], text[], text) from public, anon, authenticated;
revoke all on function public.anonymize_scrub_text(text, text[], text[]) from public, anon, authenticated;
revoke all on function public.anonymize_scrub_jsonb(jsonb, text[], text[]) from public, anon, authenticated;
revoke all on function public.anonymize_account(uuid) from public, anon, authenticated;
grant execute on function public.anonymize_account(uuid) to service_role;

comment on function public.anonymize_account(uuid) is
  'Carries out a student''s account-deletion request as an anonymisation, 30 days after the request. service_role only. See migration 20261223170000.';
