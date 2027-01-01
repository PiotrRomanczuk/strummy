-- Removing a song for good failed when a student's request pointed at it:
-- song_requests.song_id had no ON DELETE rule. The request outlives the song.

alter table public.song_requests drop constraint if exists song_requests_song_id_fkey;

alter table public.song_requests
  add constraint song_requests_song_id_fkey
  foreign key (song_id) references public.songs (id) on delete set null;
