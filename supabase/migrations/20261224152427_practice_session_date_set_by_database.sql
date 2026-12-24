-- The date of a practice session is set by the database.
--
-- created_at says when a session was logged. The same-day undo
-- (practice_sessions_delete_own_today) and the week chart read it; "last
-- practised" on student_repertoire, and with it the streak and the teacher's
-- "needs attention" list, is taken from it. The app never sends it: the column
-- default fills it in. For a signed-in user that is now the rule:
--   - a new session is dated now(); a date in the request is not used;
--   - the date of an existing session does not change (42501). The log is meant
--     to stay as it was written (docs/PRD.md, 5.4).
--
-- A trigger, because a policy cannot compare a row with what it was before.
-- Invoker rights on purpose: it has to see the role that sent the statement.
-- The service role, SECURITY DEFINER functions and direct database sessions
-- (seeds, imports, restores) are another role and give their own dates.
--
-- Additive: one function, one trigger, one column comment. Safe to re-run.

create or replace function public.practice_sessions_guard_created_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
  elsif new.created_at is distinct from old.created_at then
    raise exception 'the date of a practice session is set when it is logged and does not change'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.practice_sessions_guard_created_at() from public, anon, authenticated;

drop trigger if exists tr_practice_sessions_guard_created_at on public.practice_sessions;
create trigger tr_practice_sessions_guard_created_at
  before insert or update of created_at on public.practice_sessions
  for each row execute function public.practice_sessions_guard_created_at();

comment on column public.practice_sessions.created_at is
  'When the session was logged. For a signed-in user the database sets it and it does not change (practice_sessions_guard_created_at).';
