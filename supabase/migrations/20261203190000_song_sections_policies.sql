-- song_sections: one read policy and one write policy on the current role model (OpenProject 57, 1466).
--
-- 20260802160100_song_sections_table.sql captured six overlapping policies as they were found on dev. The write
-- policies checked the retired user_roles table and `profiles.id = auth.uid()`, which is false for every profile
-- created since the profile/auth id split, so a teacher's insert or update failed with 42501 and the section
-- editor in the song page did not save.
--
-- Sections are part of the song catalogue, so they follow `songs` (songs_*_staff): every signed-in user reads
-- them, admins and teachers write them. Each old policy is dropped by name; the two new ones replace them.

drop policy if exists "Admins and teachers can insert/update/delete song_sections" on public.song_sections;
drop policy if exists "Authenticated users can select song_sections" on public.song_sections;
drop policy if exists "song_sections_select_policy" on public.song_sections;
drop policy if exists "song_sections_insert_policy" on public.song_sections;
drop policy if exists "song_sections_update_policy" on public.song_sections;
drop policy if exists "song_sections_delete_policy" on public.song_sections;

drop policy if exists song_sections_select_authenticated on public.song_sections;
create policy song_sections_select_authenticated on public.song_sections
  for select to authenticated
  using (true);

drop policy if exists song_sections_write_staff on public.song_sections;
create policy song_sections_write_staff on public.song_sections
  for all to authenticated
  using ((select public.is_admin_or_teacher()))
  with check ((select public.is_admin_or_teacher()));
