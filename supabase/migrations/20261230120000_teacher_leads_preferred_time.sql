-- A teacher lead keeps the time that suits the teacher, and a repeat request
-- made after a phone call brings the lead back to the owner's list.
--
--   preferred_time   free text ("wtorek po 18"), at most 200 characters
--   p_reopen         true: the lead becomes `new` again and takes the source
--                    and time of this request. false (the default, which the
--                    onboarding request uses): status, first source and time
--                    of an existing lead stay as they are.
--
-- The nine-argument function is dropped in favour of one with two more
-- defaulted arguments. Two overloads would make a call by the old names
-- ambiguous; with one function, code that is already live keeps working.
--
-- Safe to re-run.

alter table public.teacher_leads
  add column if not exists preferred_time text;

comment on column public.teacher_leads.preferred_time is
  'When the teacher would like to talk, in their own words. Set by public.submit_teacher_lead().';

drop function if exists public.submit_teacher_lead(
  text, text, text, text, text, text, boolean, text, text
);

create or replace function public.submit_teacher_lead(
  p_full_name        text,
  p_email            text,
  p_phone            text default null,
  p_teaching_context text default null,
  p_student_count    text default null,
  p_biggest_pain     text default null,
  p_wants_contact    boolean default true,
  p_source           text default null,
  p_locale           text default null,
  p_preferred_time   text default null,
  p_reopen           boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email       citext := nullif(btrim(p_email), '')::citext;
  -- auth_rate_limits keys on text, so fold the case here. teacher_leads.email
  -- is citext and dedups case-insensitively already; without this the cap does
  -- not, and Anna@x.pl gets a fresh five tries straight after anna@x.pl.
  v_rate_key    text;
  v_name        text   := nullif(btrim(p_full_name), '');
  v_recent      integer;
  v_id          uuid;
begin
  v_rate_key := lower(v_email::text);

  if v_name is null then
    raise exception 'full_name is required' using errcode = 'check_violation';
  end if;
  if v_email is null or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'a valid email is required' using errcode = 'check_violation';
  end if;

  -- 5 submissions per address per hour. Generous for a human correcting a
  -- typo, useless for a script.
  select count(*) into v_recent
    from public.auth_rate_limits
   where identifier = v_rate_key
     and operation = 'submit_teacher_lead'
     and attempted_at > now() - interval '1 hour';

  if v_recent >= 5 then
    raise exception 'too many submissions, try again later' using errcode = 'check_violation';
  end if;

  insert into public.auth_rate_limits (identifier, operation)
  values (v_rate_key, 'submit_teacher_lead');

  insert into public.teacher_leads (
    full_name, email, phone, teaching_context, student_count,
    biggest_pain, wants_contact, source, locale, preferred_time
  ) values (
    v_name, v_email, nullif(btrim(p_phone), ''), nullif(btrim(p_teaching_context), ''),
    nullif(btrim(p_student_count), ''), nullif(btrim(p_biggest_pain), ''),
    coalesce(p_wants_contact, true), nullif(btrim(p_source), ''), nullif(btrim(p_locale), ''),
    nullif(left(btrim(p_preferred_time), 200), '')
  )
  on conflict (email) do update
    set full_name        = excluded.full_name,
        phone            = coalesce(excluded.phone, public.teacher_leads.phone),
        teaching_context = coalesce(excluded.teaching_context, public.teacher_leads.teaching_context),
        student_count    = coalesce(excluded.student_count, public.teacher_leads.student_count),
        biggest_pain     = coalesce(excluded.biggest_pain, public.teacher_leads.biggest_pain),
        wants_contact    = excluded.wants_contact,
        locale           = coalesce(excluded.locale, public.teacher_leads.locale),
        source           = case when p_reopen then coalesce(excluded.source, public.teacher_leads.source)
                                else coalesce(public.teacher_leads.source, excluded.source) end,
        preferred_time   = case when p_reopen then excluded.preferred_time
                                else public.teacher_leads.preferred_time end,
        status           = case when p_reopen then 'new' else public.teacher_leads.status end
  returning id into v_id;

  return v_id;
end;
$$;

-- definer-gate: skip-function submit_teacher_lead the public lead form calls it before anyone signs in, so anon keeps execute
-- Deliberately open to anon: the public form is sent before anyone signs in
-- (20261208090300_definer_grants_rpc.sql).
revoke all on function public.submit_teacher_lead(
  text, text, text, text, text, text, boolean, text, text, text, boolean
) from public;
grant execute on function public.submit_teacher_lead(
  text, text, text, text, text, text, boolean, text, text, text, boolean
) to anon, authenticated, service_role;
