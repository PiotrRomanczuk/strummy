-- A draft song (is_draft) is for staff. songs_select_active checked only
-- deleted_at, so every signed-in user read drafts, against the column's own
-- comment. A student now sees a draft only when it was given to them: it is in
-- their repertoire or in one of their lessons (owner decision 2026-12-23).
-- Parents keep songs_select_parent, which is already limited to their child's
-- lesson songs.

drop policy if exists songs_select_active on public.songs;

create policy songs_select_active on public.songs
  for select to authenticated
  using (
    (select public.is_admin())
    or (
      deleted_at is null
      and (
        is_draft is not true
        or (select public.is_teacher())
        or exists (
          select 1
            from public.student_repertoire sr
           where sr.song_id = songs.id
             and sr.student_id = (select public.current_profile_id())
        )
        or exists (
          select 1
            from public.lesson_songs ls
            join public.lessons l on l.id = ls.lesson_id
           where ls.song_id = songs.id
             and l.student_id = (select public.current_profile_id())
             and l.deleted_at is null
        )
      )
    )
  );

-- The two side doors to a draft -------------------------------------------------

-- A student adds a song to their own repertoire through this function, and the
-- policy above shows a draft that is in the repertoire: without this check a
-- student could give themselves any draft whose id they know. A draft the
-- teacher already put there is returned as before.
create or replace function public.add_song_to_my_repertoire(p_song_id uuid)
returns public.student_repertoire
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_id uuid;
  v_row public.student_repertoire;
begin
  if not public.is_student() then
    raise exception 'only students can add to their own repertoire' using errcode = 'check_violation';
  end if;

  v_student_id := public.current_profile_id();
  if v_student_id is null then
    raise exception 'no profile for current user' using errcode = 'check_violation';
  end if;

  -- Reject unknown, soft-deleted and draft songs here rather than leaning on
  -- the FK: the FK would accept them. A draft is fine only when it is already
  -- in this student's repertoire (their teacher gave it to them).
  if not exists (
    select 1 from public.songs s
     where s.id = p_song_id
       and s.deleted_at is null
       and (
         s.is_draft is not true
         or exists (
           select 1 from public.student_repertoire sr
            where sr.student_id = v_student_id and sr.song_id = s.id
         )
       )
  ) then
    raise exception 'song % not available', p_song_id using errcode = 'check_violation';
  end if;

  insert into public.student_repertoire (student_id, song_id, current_status, added_by_student)
  values (v_student_id, p_song_id, 'to_learn', true)
  on conflict (student_id, song_id) do nothing;

  -- Re-read rather than using RETURNING: on conflict the insert returns no
  -- row, and the caller still wants the existing entry back so the UI can
  -- reflect the true state instead of reporting a failure.
  select * into v_row
    from public.student_repertoire
   where student_id = v_student_id and song_id = p_song_id;

  return v_row;
end;
$$;

revoke all on function public.add_song_to_my_repertoire(uuid) from public, anon;
grant execute on function public.add_song_to_my_repertoire(uuid) to authenticated;

-- Sections carry a song's lyrics, chords and tab, and every signed-in user read
-- all of them (`using (true)`): a section is now readable when its song is.
drop policy if exists song_sections_select_authenticated on public.song_sections;
create policy song_sections_select_authenticated on public.song_sections
  for select to authenticated
  using (exists (select 1 from public.songs s where s.id = song_sections.song_id));
