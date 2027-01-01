-- The teacher's own recordings of a song, kept as links (owner decision
-- 2026-12-28: the videos live on YouTube and TikTok, Strummy stores where).
--
--   song_id      the song the recording is of
--   kind         full (the whole song) | slow | fragment (one hard part) | short
--   url          one video on YouTube or TikTok, in the form the app writes
--   created_by   the profile that added it
--
-- songs.youtube_url stays what it is: the original recording the song card
-- plays along with. song_videos stays the table of files on Google Drive.
--
-- Who reads: staff, and a student for the songs given to them (repertoire or a
-- lesson), as with song_videos. The full videos are unlisted, so the library
-- as a whole does not show them to every student. A demo account reads none:
-- anybody can sign in to the public demo, as its teacher too.
-- Who writes: a teacher adds; the author or an admin removes, as with
-- exercises, videos and files (20261224100000). There is no update: a wrong
-- link is removed and added again. A demo account changes nothing.
--
-- Additive: a new table, nothing existing is touched. Safe to re-run.

create table if not exists public.song_recordings (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs (id) on delete cascade,
  kind text not null,
  url text not null,
  created_by uuid references public.profiles (id) on delete set null default public.current_profile_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint song_recordings_kind_known check (kind in ('full', 'slow', 'fragment', 'short')),
  -- The page puts this address in a frame and in a link: only these two sites.
  constraint song_recordings_url_site check (
    char_length(url) <= 300
    and url ~ '^https://(www\.youtube\.com|([a-z]+\.)?tiktok\.com)/[^[:space:]]+$'
  ),
  -- Also the index for "the recordings of this song".
  constraint song_recordings_song_url_unique unique (song_id, url)
);

create index if not exists idx_song_recordings_created_by on public.song_recordings (created_by);

drop trigger if exists trg_song_recordings_set_updated_at on public.song_recordings;
create trigger trg_song_recordings_set_updated_at
  before update on public.song_recordings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_demo_account_guard on public.song_recordings;
create trigger trg_demo_account_guard
  before insert or update or delete on public.song_recordings
  for each row execute function public.demo_account_shared_data_guard();

alter table public.song_recordings enable row level security;

revoke all on public.song_recordings from anon, authenticated;
grant select, insert, delete on public.song_recordings to authenticated;
grant all on public.song_recordings to service_role;

drop policy if exists song_recordings_select on public.song_recordings;
create policy song_recordings_select on public.song_recordings
  for select to authenticated
  using (
    not (select public.is_demo_account())
    and (
      (select public.is_admin_or_teacher())
      or (
        (select public.is_student())
        -- Read with the student's own rights on songs: nothing of a deleted song.
        and exists (select 1 from public.songs s where s.id = song_recordings.song_id)
        and (
          exists (
            select 1
              from public.student_repertoire sr
             where sr.song_id = song_recordings.song_id
               and sr.student_id = (select public.current_profile_id())
          )
          or exists (
            select 1
              from public.lesson_songs ls
              join public.lessons l on l.id = ls.lesson_id
             where ls.song_id = song_recordings.song_id
               and l.student_id = (select public.current_profile_id())
               and l.deleted_at is null
          )
        )
      )
    )
  );

drop policy if exists song_recordings_insert on public.song_recordings;
create policy song_recordings_insert on public.song_recordings
  for insert to authenticated
  with check (
    (select public.is_admin_or_teacher())
    and created_by = (select public.current_profile_id())
    and exists (
      select 1 from public.songs s where s.id = song_recordings.song_id and s.deleted_at is null
    )
  );

drop policy if exists song_recordings_delete on public.song_recordings;
create policy song_recordings_delete on public.song_recordings
  for delete to authenticated
  using (
    (select public.is_admin())
    or ((select public.is_teacher()) and created_by = (select public.current_profile_id()))
  );
