-- 2026-12-30 · The fields that decide what a student pays belong to the admin (OpenProject #4280).
--
-- Billing is run by the admin only. The app refuses everybody else; these triggers make the database refuse
-- too, whichever way the row is written: the table API, an RPC, an insert or a change of status.
--   profiles.lesson_rate, profiles.billing_cycle   price a sale
--   lessons.absence_billable                       takes a paid lesson from the balance
-- Server code (the service role, or a session without a token) and admins pass. Saving a row without changing
-- these fields passes for everyone. Safe to re-run.

create or replace function public.guard_student_rate()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.lesson_rate is null and new.billing_cycle is null then
      return new;
    end if;
  elsif new.lesson_rate is not distinct from old.lesson_rate
    and new.billing_cycle is not distinct from old.billing_cycle then
    return new;
  end if;

  if auth.jwt() is null or (auth.jwt() ->> 'role') = 'service_role' or public.is_admin() then
    return new;
  end if;
  raise exception 'billing: only an admin can change the lesson rate' using errcode = '42501';
end;
$$;

comment on function public.guard_student_rate() is
  'Trigger: only an admin or server code sets or changes profiles.lesson_rate and billing_cycle.';

create or replace function public.guard_absence_billable()
returns trigger
language plpgsql
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if not new.absence_billable then
      return new;
    end if;
  elsif new.absence_billable is not distinct from old.absence_billable then
    return new;
  end if;

  if auth.jwt() is null or (auth.jwt() ->> 'role') = 'service_role' or public.is_admin() then
    return new;
  end if;
  raise exception 'billing: only an admin can count a missed lesson' using errcode = '42501';
end;
$$;

comment on function public.guard_absence_billable() is
  'Trigger: only an admin or server code sets lessons.absence_billable or takes it back, also by a change of status.';

revoke all on function public.guard_student_rate() from public, anon, authenticated;
revoke all on function public.guard_absence_billable() from public, anon, authenticated;

drop trigger if exists trg_profiles_guard_student_rate on public.profiles;
create trigger trg_profiles_guard_student_rate
  before insert or update of lesson_rate, billing_cycle
  on public.profiles
  for each row execute function public.guard_student_rate();

-- Triggers fire in the order of their names: this one runs after trg_lessons_clear_absence_billable, so it
-- sees the mark that a change of status has just removed.
drop trigger if exists trg_lessons_guard_absence_billable on public.lessons;
create trigger trg_lessons_guard_absence_billable
  before insert or update of status, absence_billable
  on public.lessons
  for each row execute function public.guard_absence_billable();
