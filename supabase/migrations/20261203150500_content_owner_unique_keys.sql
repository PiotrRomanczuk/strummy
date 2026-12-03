-- Uniqueness per owner for content_posts and hashtag_sets (OpenProject 1486, follow-up to 20261203150000).
--
-- Once each teacher sees only their own rows, the global keys from the baseline made one teacher's row block
-- another's: teacher B could not name a hashtag set "core" if teacher A had one (409, and the error revealed that
-- A's set exists), nor schedule the same song on the same platform at the same time as A. Both keys now include
-- owner_id. NULLS NOT DISTINCT keeps the old behaviour among the ownerless rows that predate owner_id.
--
-- Dropping the two constraints is classified as destructive: this file waits for approval on production-db.

alter table public.hashtag_sets drop constraint if exists hashtag_sets_name_key;
create unique index if not exists hashtag_sets_owner_name_key
  on public.hashtag_sets (owner_id, name) nulls not distinct;

alter table public.content_posts drop constraint if exists content_posts_unique_slot;
create unique index if not exists content_posts_owner_slot_key
  on public.content_posts (owner_id, song_id, platform, scheduled_at) nulls not distinct;
