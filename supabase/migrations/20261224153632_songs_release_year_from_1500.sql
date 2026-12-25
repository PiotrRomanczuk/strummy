-- songs.release_year accepts 1500–2100, the range the song form and its schema already allow
-- (schemas/SongFormSchema.ts). The constraint started at 1900, so a song with the year of a classical piece could
-- not be saved. Every year accepted so far still is, so no stored row can fail the new check.

alter table public.songs drop constraint if exists songs_release_year_check;
alter table public.songs
  add constraint songs_release_year_check check (release_year >= 1500 and release_year <= 2100);
