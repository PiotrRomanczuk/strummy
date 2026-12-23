-- Song deletion (owner decision 2026-12-23): a teacher moves a song to the bin
-- through soft_delete_song_with_cascade (refused while a scheduled or running
-- lesson uses the song); removing the row for good is the admin's alone.
--
-- songs_delete_staff let every teacher DELETE any row of the shared library
-- straight from a client, and the foreign keys then removed students'
-- repertoire, status history, lesson songs and videos with it.

drop policy if exists songs_delete_staff on public.songs;
drop policy if exists songs_delete_admin on public.songs;

create policy songs_delete_admin on public.songs
  for delete to authenticated
  using ((select public.is_admin()));
