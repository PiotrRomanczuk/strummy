-- A profile with sales cannot be deleted (owner's decision, 2026-12-24).
--
-- package_purchases, lesson_credit_entries and billing_customers reference
-- profiles with on delete cascade, so deleting a student took the sales, the
-- payments and the credit ledger with it. Payment history is kept: the
-- student is archived instead (their rows stay, they leave the active list).
--
-- profiles_with_sales_kept: BEFORE DELETE on profiles. A profile that a sale
-- names as its student, its teacher or its payer is refused with SQLSTATE
-- SA409 for every request made by a signed-in or anonymous user, whatever
-- function the delete runs in: "Delete profile" on the student card (RPC
-- teacher_delete_shadow_student) and an admin's plain DELETE. A withdrawn
-- sale counts too: it may have an invoice. The service role and a direct
-- database session (maintenance, the test cleanup) may still delete it, like
-- profiles_anonymized_kept, whose shape this follows.
--
-- The RPC checks "own student" before it deletes, so a teacher who does not
-- teach the student is still told only that, and learns nothing about sales.
-- trg_profiles_anonymized_kept sorts first and keeps its own answer.
--
-- SECURITY DEFINER: the check has to see every teacher's sales, not only
-- those the caller may read.
--
-- Additive: a new function and a new trigger.

create or replace function public.profiles_with_sales_kept()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon')
     and exists (
       select 1 from public.package_purchases s
       where s.student_id = old.id or s.teacher_id = old.id or s.payer_id = old.id
     ) then
    raise exception 'profiles: a profile with sales is kept and cannot be deleted'
      using errcode = 'SA409';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_profiles_with_sales_kept on public.profiles;
create trigger trg_profiles_with_sales_kept
  before delete on public.profiles
  for each row execute function public.profiles_with_sales_kept();

revoke all on function public.profiles_with_sales_kept() from public, anon, authenticated;

comment on function public.profiles_with_sales_kept() is
  'Refuses (SA409) deleting a profile named in a sale (student, teacher or payer) from a signed-in or anonymous request; payment history stays. See migration 20261224150000.';
