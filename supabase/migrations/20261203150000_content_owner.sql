-- Content production: every post and hashtag set has an owner (OP 1486).
--
-- Before: content_posts, content_post_metrics and hashtag_sets were gated by
-- is_admin_or_teacher() alone, so any teacher read, changed and deleted every
-- other teacher's posts. Now: an admin sees everything; a teacher only rows
-- they own (metrics follow their post).
--
-- owner_id defaults to the creator's profile, so the app's inserts need no
-- change. Existing rows keep owner_id null: they are visible to admins only
-- (the owner's own content). No backfill, so nothing here rewrites rows.
-- Additive: new column, new index, policies dropped and recreated by name.

alter table public.content_posts
  add column if not exists owner_id uuid default public.current_profile_id()
    references public.profiles(id) on delete cascade;
alter table public.hashtag_sets
  add column if not exists owner_id uuid default public.current_profile_id()
    references public.profiles(id) on delete cascade;

create index if not exists ix_content_posts_owner on public.content_posts (owner_id);
create index if not exists ix_hashtag_sets_owner on public.hashtag_sets (owner_id);

comment on column public.content_posts.owner_id is
  'Profile that owns the post (default: the creator). Null = legacy row, admins only.';
comment on column public.hashtag_sets.owner_id is
  'Profile that owns the set (default: the creator). Null = legacy row, admins only.';

-- Admin: everything. Teacher: own rows only.
create or replace function public.owns_content(p_owner_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select public.is_admin()
      or (public.is_teacher() and p_owner_id = public.current_profile_id());
$$;

comment on function public.owns_content(uuid) is
  'RLS helper for content tables: admin, or the teacher who owns the row.';

-- content_posts
drop policy if exists content_posts_select on public.content_posts;
drop policy if exists content_posts_insert on public.content_posts;
drop policy if exists content_posts_update on public.content_posts;
drop policy if exists content_posts_delete on public.content_posts;
create policy content_posts_select on public.content_posts
  for select to authenticated using (public.owns_content(owner_id));
create policy content_posts_insert on public.content_posts
  for insert to authenticated with check (public.owns_content(owner_id));
create policy content_posts_update on public.content_posts
  for update to authenticated
  using (public.owns_content(owner_id)) with check (public.owns_content(owner_id));
create policy content_posts_delete on public.content_posts
  for delete to authenticated using (public.owns_content(owner_id));

-- hashtag_sets
drop policy if exists hashtag_sets_select on public.hashtag_sets;
drop policy if exists hashtag_sets_insert on public.hashtag_sets;
drop policy if exists hashtag_sets_update on public.hashtag_sets;
drop policy if exists hashtag_sets_delete on public.hashtag_sets;
create policy hashtag_sets_select on public.hashtag_sets
  for select to authenticated using (public.owns_content(owner_id));
create policy hashtag_sets_insert on public.hashtag_sets
  for insert to authenticated with check (public.owns_content(owner_id));
create policy hashtag_sets_update on public.hashtag_sets
  for update to authenticated
  using (public.owns_content(owner_id)) with check (public.owns_content(owner_id));
create policy hashtag_sets_delete on public.hashtag_sets
  for delete to authenticated using (public.owns_content(owner_id));

-- content_post_metrics: through the post (the subquery runs under the
-- caller's RLS on content_posts, so it only finds posts they may see).
drop policy if exists content_post_metrics_select on public.content_post_metrics;
drop policy if exists content_post_metrics_insert on public.content_post_metrics;
drop policy if exists content_post_metrics_delete on public.content_post_metrics;
create policy content_post_metrics_select on public.content_post_metrics
  for select to authenticated
  using (exists (select 1 from public.content_posts p where p.id = post_id));
create policy content_post_metrics_insert on public.content_post_metrics
  for insert to authenticated
  with check (public.is_admin_or_teacher()
              and exists (select 1 from public.content_posts p where p.id = post_id));
create policy content_post_metrics_delete on public.content_post_metrics
  for delete to authenticated
  using (public.is_admin_or_teacher()
         and exists (select 1 from public.content_posts p where p.id = post_id));
