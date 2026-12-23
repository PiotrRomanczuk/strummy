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
