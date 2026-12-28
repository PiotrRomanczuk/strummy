-- A demo account reads a song's techniques, card review and exercises and does
-- not change them, whatever its role: the rule 20261224160000 sets for the
-- tables everybody shares, on three more of them.
--
-- The trigger and its function are those of 20261224160000
-- (demo_account_shared_data_guard, called without an argument: every insert,
-- update and delete of a demo account is refused). The tables' own policies
-- stay as they are, so what anybody else may read or write does not change. The
-- service role and direct database sessions have no auth.uid() and are not
-- affected.
--
-- Additive: one trigger per table. Safe to re-run.

do $$
declare
  t text;
begin
  foreach t in array array['song_techniques', 'song_card_reviews', 'song_exercises'] loop
    execute format('drop trigger if exists trg_demo_account_guard on public.%I', t);
    execute format(
      'create trigger trg_demo_account_guard before insert or update or delete on public.%I '
      'for each row execute function public.demo_account_shared_data_guard()', t);
  end loop;
end $$;
