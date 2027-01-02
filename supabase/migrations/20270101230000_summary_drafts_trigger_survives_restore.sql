-- Migration: the drafts trigger reads the same after a dump and a restore
-- ============================================================================
-- Date: 2027-01-01.
--
-- tr_profiles_drop_summary_drafts (20261224160051) compares profiles.email, a
-- citext column, without a cast. pg_dump writes its files for an empty
-- search_path, where the operator of citext (schema public) is not found, so a
-- restored database keeps the comparison as text. The restored trigger then
-- differs from the one the migrations create: db-parity, which rebuilds
-- production from a dump, reported 4 lines of drift between equal databases,
-- and a StrummyTest rebuilt from a backup would do the same.
--
-- The cast says what a restore makes of it anyway. A change of letter case
-- alone now runs the function too; it deletes only when the NEW address is the
-- one of an anonymised profile, so nothing else is affected.
--
-- Additive: recreates one trigger under its own name. Safe to re-run.
-- ============================================================================

drop trigger if exists tr_profiles_drop_summary_drafts on public.profiles;
create trigger tr_profiles_drop_summary_drafts
  after update of email on public.profiles
  for each row
  when (new.email::text is distinct from old.email::text)
  execute function public.tr_drop_summary_drafts_of_anonymized_student();
