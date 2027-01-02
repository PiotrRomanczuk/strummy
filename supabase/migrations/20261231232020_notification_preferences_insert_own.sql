-- A person can save a notification switch that has no row yet.
--
-- initialize_notification_preferences() gives a new profile one row per type it
-- knows; the types added later (student_joined, theory questions, billing) have
-- none, and a type without a row counts as switched on. The settings page saves
-- a switch with an upsert, which needs an INSERT policy: a person's own rows
-- only, as in the select and update policies. No row is written here.
--
-- Additive and safe to re-run. The table's grants stay as they are.

drop policy if exists notification_preferences_insert_own on public.notification_preferences;
create policy notification_preferences_insert_own on public.notification_preferences
  for insert
  to authenticated
  with check (profile_id = (select public.current_profile_id()));
