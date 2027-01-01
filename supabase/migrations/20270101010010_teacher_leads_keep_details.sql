-- A teacher lead keeps the details it was filed with.
--
-- A repeat request for the same address fills in what is still blank; name,
-- consent and contact details on file stay. The mail to the owner about a request
-- through the form carries the values of that request. What p_reopen does
-- to status, source and preferred_time is unchanged
-- (20261230120000_teacher_leads_preferred_time.sql).
--
-- Next to the five submissions an hour per address there is now an hourly cap
-- for the form as a whole, with the same error, which the form already shows.
--
-- Same signature, idempotent; the running code needs no change.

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

  -- 50 submissions per hour from all addresses together, far above what the
  -- form sees in a day.
  select count(*) into v_recent
    from public.auth_rate_limits
   where operation = 'submit_teacher_lead'
     and attempted_at > now() - interval '1 hour';

  if v_recent >= 50 then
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
  -- Whoever sends the form has not shown that the address is theirs, so the
  -- details already on file win and a repeat request only fills in blanks.
  on conflict (email) do update
    set phone            = coalesce(public.teacher_leads.phone, excluded.phone),
        teaching_context = coalesce(public.teacher_leads.teaching_context, excluded.teaching_context),
        student_count    = coalesce(public.teacher_leads.student_count, excluded.student_count),
        biggest_pain     = coalesce(public.teacher_leads.biggest_pain, excluded.biggest_pain),
        locale           = coalesce(public.teacher_leads.locale, excluded.locale),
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
