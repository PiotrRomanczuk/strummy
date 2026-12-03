-- Uniqueness per owner for content_posts and hashtag_sets (OpenProject 1486, follow-up to 20261203150000).
--
-- Once each teacher sees only their own rows, the global keys from the baseline made one teacher's row block
-- another's: teacher B could not name a hashtag set "core" if teacher A had one (409, and the error revealed that
-- A's set exists), nor schedule the same song on the same platform at the same time as A. Both keys now include
-- owner_id. Rows without an owner (they predate owner_id) are grouped together, as before: hashtag_sets with
-- NULLS NOT DISTINCT (name is never null); content_posts through coalesce(owner_id, nil uuid), because
-- scheduled_at stays nullable and several undated drafts of one song and platform must remain possible.
--
-- Dropping the two constraints is classified as destructive: this file waits for approval on production-db.

alter table public.hashtag_sets drop constraint if exists hashtag_sets_name_key;
create unique index if not exists hashtag_sets_owner_name_key
  on public.hashtag_sets (owner_id, name) nulls not distinct;

alter table public.content_posts drop constraint if exists content_posts_unique_slot;
create unique index if not exists content_posts_owner_slot_key
  on public.content_posts (
    coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid), song_id, platform, scheduled_at
  );
