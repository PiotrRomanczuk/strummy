-- Spotify matches are the admin's (owner decision 2026-12-23): the routes that
-- list, approve and reject them are admin-only, and so is the table. A teacher
-- could read, insert and update matches straight from a client.

drop policy if exists spotify_matches_select on public.spotify_matches;
drop policy if exists spotify_matches_insert on public.spotify_matches;
drop policy if exists spotify_matches_update on public.spotify_matches;

create policy spotify_matches_select on public.spotify_matches
  for select to authenticated
  using ((select public.is_admin()));

create policy spotify_matches_insert on public.spotify_matches
  for insert to authenticated
  with check ((select public.is_admin()));

create policy spotify_matches_update on public.spotify_matches
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

revoke all on public.spotify_matches from anon;
