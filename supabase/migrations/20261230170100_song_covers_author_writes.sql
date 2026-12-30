-- A cover image follows its song: only the teacher who added the song, or an
-- admin, replaces or removes it (the rule of songs, 20261230160000). A demo account writes none: the browser
-- uploads straight to Storage, past the app's demo guard.
--
-- Two kinds of object names (lib/storage/songCover.ts):
--   <song id>/cover.<ext>  the cover of a saved song: whoever may change the song;
--   <random uuid>.<ext>    uploaded before the song exists: whoever uploaded it.

create or replace function public.may_write_song_cover(p_name text, p_owner_id text)
returns boolean
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select not public.is_demo_account()
     and (
       public.is_admin()
       or (
        public.is_teacher()
        and case
          when position('/' in p_name) > 0 then exists (
            select 1 from public.songs s
             where s.id::text = split_part(p_name, '/', 1)
               and public.owns_content(s.created_by)
          )
          else p_owner_id = (select auth.uid())::text
        end
       )
     );
$$;

comment on function public.may_write_song_cover(text, text) is
  'RLS helper for the song-covers bucket: may the caller write the object with this name, uploaded by this account.';

revoke all on function public.may_write_song_cover(text, text) from public, anon;
grant execute on function public.may_write_song_cover(text, text) to authenticated, service_role;

-- Skipped where Storage is off, like 20260723000001 that creates the bucket.
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema absent, skipping the song-covers policies';
    return;
  end if;

  execute 'drop policy if exists song_covers_staff_insert on storage.objects';
  execute $sql$
    create policy song_covers_staff_insert on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'song-covers'
        and public.may_write_song_cover(name, (select auth.uid())::text)
      )
  $sql$;

  execute 'drop policy if exists song_covers_staff_update on storage.objects';
  execute $sql$
    create policy song_covers_staff_update on storage.objects
      for update to authenticated
      using (bucket_id = 'song-covers' and public.may_write_song_cover(name, owner_id))
      with check (bucket_id = 'song-covers' and public.may_write_song_cover(name, owner_id))
  $sql$;

  execute 'drop policy if exists song_covers_staff_delete on storage.objects';
  execute $sql$
    create policy song_covers_staff_delete on storage.objects
      for delete to authenticated
      using (bucket_id = 'song-covers' and public.may_write_song_cover(name, owner_id))
  $sql$;
end $$;
