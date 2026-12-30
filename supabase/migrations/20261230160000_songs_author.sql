-- A song has an author account (owner decision 2026-12-29): every teacher reads
-- the shared library, a song is changed or binned only by the teacher who added
-- it, or by an admin. songs.author is the ARTIST; the account is created_by.
--
-- Same rule and the same helper as content_posts (20261203150000):
-- public.owns_content(owner) = admin, or the teacher who owns the row.
-- Existing songs keep created_by null: they are the admin's. No backfill, so
-- nothing here rewrites a row (the default is set after the column is added).

alter table public.songs
  add column if not exists created_by uuid references public.profiles (id) on delete set null;
alter table public.songs
  alter column created_by set default public.current_profile_id();

create index if not exists ix_songs_created_by on public.songs (created_by);

comment on column public.songs.created_by is
  'Profile that added the song (default: the caller) and may change it. Null = admins only. Not songs.author, which is the artist.';

-- songs ------------------------------------------------------------------------

drop policy if exists songs_insert_staff on public.songs;
create policy songs_insert_staff on public.songs
  for insert to authenticated
  with check (public.owns_content(created_by));

drop policy if exists songs_update_staff on public.songs;
create policy songs_update_staff on public.songs
  for update to authenticated
  using (public.owns_content(created_by))
  with check (public.owns_content(created_by));

-- What belongs to the song follows the song -------------------------------------
-- The lookup runs under the caller's own policies on songs.

drop policy if exists song_sections_write_staff on public.song_sections;
create policy song_sections_write_staff on public.song_sections
  for all to authenticated
  using (exists (
    select 1 from public.songs s
     where s.id = song_sections.song_id and public.owns_content(s.created_by)))
  with check (exists (
    select 1 from public.songs s
     where s.id = song_sections.song_id and public.owns_content(s.created_by)));

drop policy if exists song_card_reviews_insert_staff on public.song_card_reviews;
create policy song_card_reviews_insert_staff on public.song_card_reviews
  for insert to authenticated
  with check (exists (
    select 1 from public.songs s
     where s.id = song_card_reviews.song_id and public.owns_content(s.created_by)));

drop policy if exists song_card_reviews_update_staff on public.song_card_reviews;
create policy song_card_reviews_update_staff on public.song_card_reviews
  for update to authenticated
  using (exists (
    select 1 from public.songs s
     where s.id = song_card_reviews.song_id and public.owns_content(s.created_by)))
  with check (exists (
    select 1 from public.songs s
     where s.id = song_card_reviews.song_id and public.owns_content(s.created_by)));

drop policy if exists song_techniques_insert_staff on public.song_techniques;
create policy song_techniques_insert_staff on public.song_techniques
  for insert to authenticated
  with check (exists (
    select 1 from public.songs s
     where s.id = song_techniques.song_id and public.owns_content(s.created_by)));

drop policy if exists song_techniques_update_staff on public.song_techniques;
create policy song_techniques_update_staff on public.song_techniques
  for update to authenticated
  using (exists (
    select 1 from public.songs s
     where s.id = song_techniques.song_id and public.owns_content(s.created_by)))
  with check (exists (
    select 1 from public.songs s
     where s.id = song_techniques.song_id and public.owns_content(s.created_by)));

drop policy if exists song_techniques_delete_staff on public.song_techniques;
create policy song_techniques_delete_staff on public.song_techniques
  for delete to authenticated
  using (exists (
    select 1 from public.songs s
     where s.id = song_techniques.song_id and public.owns_content(s.created_by)));

-- The bin ------------------------------------------------------------------------
-- The function runs as its owner, so the rule is repeated inside. The API calls
-- it as the service role and says who is asking in user_uuid; a signed-in caller
-- is who the token says, whatever user_uuid holds. No one named = trusted code.
-- Binning takes the song out of lessons and repertoires, so an author may not do
-- it to a song that another teacher's lesson, homework or student uses; an admin may.
create or replace function public.soft_delete_song_with_cascade(song_uuid uuid, user_uuid uuid)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    song_record record;
    v_uid uuid := coalesce((select auth.uid()), user_uuid);
    v_is_admin boolean;
    v_profile_id uuid;
    lesson_assignments_count integer;
    repertoire_deactivated_count integer;
begin
    if (select auth.uid()) is not null and not (select public.is_admin_or_teacher()) then
        raise exception 'only a teacher or an admin can delete a song'
            using errcode = '42501';
    end if;

    -- Check if song exists and is not already deleted
    select * into song_record from songs where id = song_uuid and deleted_at is null;
    if not found then
        return json_build_object('success', false, 'error', 'Song not found or already deleted');
    end if;

    if v_uid is not null then
        select p.id, p.is_admin into v_profile_id, v_is_admin from profiles p where p.user_id = v_uid;
        if v_is_admin is not true then
            if v_profile_id is null or song_record.created_by is distinct from v_profile_id then
                return json_build_object('success', false, 'error', 'Only the teacher who added the song or an admin can delete it');
            end if;
            if exists (
                select 1 from lesson_songs ls join lessons l on l.id = ls.lesson_id
                 where ls.song_id = song_uuid
                   and l.deleted_at is null
                   and l.teacher_id is distinct from v_profile_id
            ) or exists (
                select 1 from assignments a
                 where a.song_id = song_uuid
                   and a.deleted_at is null
                   and a.teacher_id is distinct from v_profile_id
            ) or exists (
                select 1 from student_repertoire sr
                 where sr.song_id = song_uuid
                   and sr.is_active
                   and not teacher_teaches_student(v_profile_id, sr.student_id)
                   and exists (
                       select 1 from teacher_student_links k
                        where k.student_id = sr.student_id and k.ended_at is null)
            ) then
                return json_build_object('success', false, 'error', 'Another teacher uses this song');
            end if;
        end if;
    end if;

    -- Check for active lesson assignments
    if has_active_lesson_assignments(song_uuid) then
        return json_build_object('success', false, 'error', 'Cannot delete song with active lesson assignments');
    end if;

    -- Count related records before deletion
    select count(*) into lesson_assignments_count from lesson_songs where song_id = song_uuid;

    -- Soft delete the song
    update songs set deleted_at = now() where id = song_uuid;

    -- Cascade: remove lesson song assignments (hard delete, junction records)
    delete from lesson_songs where song_id = song_uuid;

    -- Cascade: deactivate student repertoire entries for this song. Keep the
    -- rows (progress/practice history) but hide them from active views.
    update student_repertoire
        set is_active = false, updated_at = now()
        where song_id = song_uuid and is_active = true;
    get diagnostics repertoire_deactivated_count = row_count;

    return json_build_object(
        'success', true,
        'lesson_assignments_removed', lesson_assignments_count,
        'favorite_assignments_removed', repertoire_deactivated_count
    );
end;
$$;

revoke execute on function public.soft_delete_song_with_cascade(uuid, uuid) from public, anon;
grant execute on function public.soft_delete_song_with_cascade(uuid, uuid) to authenticated, service_role;
