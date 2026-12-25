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

-- The bin has one door. songs_update_staff lets a teacher update any column,
-- deleted_at included, which skipped the active-lesson check and the cascade
-- of soft_delete_song_with_cascade. A signed-in caller who is not an admin may
-- no longer change deleted_at directly; the definer function (it runs as its
-- owner) and the service role still can. Invoker rights on purpose: the
-- trigger has to see the role that sent the statement.
create or replace function public.songs_guard_deleted_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
    if new.deleted_at is distinct from old.deleted_at
       and current_user = 'authenticated'
       and not (select public.is_admin()) then
        raise exception 'a song goes to the bin through soft_delete_song_with_cascade; only an admin restores it'
            using errcode = '42501';
    end if;
    return new;
end;
$$;

revoke execute on function public.songs_guard_deleted_at() from public, anon;

drop trigger if exists songs_guard_deleted_at on public.songs;
create trigger songs_guard_deleted_at
  before update of deleted_at on public.songs
  for each row execute function public.songs_guard_deleted_at();
