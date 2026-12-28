-- What hangs on a song is readable where the song itself is. 20261224110000 did this for song_sections; here for:
--
--   1. song_difficulty_metrics(): the numbers of the songs the caller may read, by the rule of songs_select_active;
--   2. song_card_for_student(): no card for a song that was deleted;
--   3. song_videos_select_student: a student reads the videos of the songs they may read.
--
-- Signatures, grants and returned columns stay the same, so the running code needs no change. No row changes.

-- 1. The numbers behind the difficulty filter ------------------------------------------------------------------

create or replace function public.song_difficulty_metrics()
returns table (
  song_id uuid,
  barre_share numeric,
  chord_changes_per_bar numeric,
  strum_off_beat numeric,
  strum_sixteenths numeric,
  chord_count int
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    a.song_id,
    case when jsonb_typeof(m -> 'barre_share') = 'number' then (m ->> 'barre_share')::numeric end,
    case when jsonb_typeof(m -> 'chord_changes_per_bar') = 'number'
      then (m ->> 'chord_changes_per_bar')::numeric end,
    case when jsonb_typeof(m -> 'strum_off_beat') = 'number' then (m ->> 'strum_off_beat')::numeric end,
    case when jsonb_typeof(m -> 'strum_sixteenths') = 'number' then (m ->> 'strum_sixteenths')::numeric end,
    case when jsonb_typeof(m -> 'chords') = 'number' then round((m ->> 'chords')::numeric)::int end
  from public.song_analyses a
  join public.songs s on s.id = a.song_id and s.deleted_at is null
  cross join lateral (select a.analysis -> 'metrics' as m) x
  where (select public.current_profile_id()) is not null
    and jsonb_typeof(x.m) = 'object'
    and (
      s.is_draft is not true
      or (select public.is_admin_or_teacher())
      or exists (
        select 1
          from public.student_repertoire sr
         where sr.song_id = s.id
           and sr.student_id = (select public.current_profile_id())
      )
      or exists (
        select 1
          from public.lesson_songs ls
          join public.lessons l on l.id = ls.lesson_id
         where ls.song_id = s.id
           and l.student_id = (select public.current_profile_id())
           and l.deleted_at is null
      )
    );
$$;

-- 2. The song card ----------------------------------------------------------------------------------------------

-- As in 20261205130000, with one check more: the song is not deleted.
create or replace function public.song_card_for_student(p_song_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile uuid := public.current_profile_id();
  v_analysis jsonb;
  v_segments jsonb;
  v_review jsonb;
begin
  if v_profile is null then
    return null;
  end if;
  if not exists (select 1 from public.songs s where s.id = p_song_id and s.deleted_at is null) then
    return null;
  end if;
  if not public.is_admin_or_teacher() and not exists (
    select 1 from public.student_repertoire r where r.song_id = p_song_id and r.student_id = v_profile
  ) then
    return null;
  end if;

  select jsonb_build_object(
      'source_url', a.source_url,
      'created', a.analysis -> 'created',
      'duration_s', a.analysis -> 'duration_s',
      'grid', a.analysis -> 'grid',
      'key', a.analysis -> 'key',
      'chords', a.analysis -> 'chords',
      'rhythm', (
        select coalesce(jsonb_agg(t), '[]'::jsonb)
        from jsonb_array_elements(coalesce(a.analysis -> 'rhythm', '[]'::jsonb)) as t
        where t ->> 'track' = 'Gitara'
      ),
      'capo', case
        when jsonb_typeof(a.analysis #> '{harmony,capo}') = 'object' then jsonb_build_object(
          'fret', a.analysis #> '{harmony,capo,fret}',
          'shapes', coalesce(a.analysis #> '{harmony,capo,shapes}', '{}'::jsonb)
        )
      end
    )
    into v_analysis
  from public.song_analyses a
  where a.song_id = p_song_id;
  if v_analysis is null then
    return null;
  end if;

  select jsonb_build_object(
      'recording_url', s.recording_url,
      'parts', (
        select jsonb_agg(
          jsonb_build_object(
            'n', p -> 'n', 'label', p -> 'label', 'name', p -> 'name', 'repeat_of', p -> 'repeat_of',
            'first_bar', p -> 'first_bar', 'bars', p -> 'bars', 'start_s', p -> 'start_s', 'end_s', p -> 'end_s',
            'bpm', p -> 'bpm', 'vocals', p -> 'vocals', 'chords', p -> 'chords', 'loop', p -> 'loop',
            'roman', coalesce(p -> 'roman', '[]'::jsonb), 'bass', p -> 'bass',
            'drums', null, 'levels', '{}'::jsonb
          ) order by ord
        )
        from jsonb_array_elements(s.parts) with ordinality as x (p, ord)
      ),
      'bass_bars', s.bass_bars
    )
    into v_segments
  from public.song_segments s
  where s.song_id = p_song_id;

  select jsonb_build_object(
      'recording_url', r.recording_url,
      'approved_groups', to_jsonb(r.approved_groups),
      'strums', r.strums,
      'chord_edits', r.chord_edits
    )
    into v_review
  from public.song_card_reviews r
  where r.song_id = p_song_id;

  return jsonb_build_object('analysis', v_analysis, 'segments', v_segments, 'review', v_review);
end;
$$;

-- 3. Videos ----------------------------------------------------------------------------------------------------

drop policy if exists song_videos_select_student on public.song_videos;
create policy song_videos_select_student on public.song_videos
  for select to authenticated
  using (
    (select public.is_student())
    -- Read with the student's own rights on songs.
    and exists (select 1 from public.songs s where s.id = song_videos.song_id)
    and (
      exists (
        select 1
          from public.student_repertoire sr
         where sr.song_id = song_videos.song_id
           and sr.student_id = (select public.current_profile_id())
      )
      or exists (
        select 1
          from public.lesson_songs ls
          join public.lessons l on l.id = ls.lesson_id
         where ls.song_id = song_videos.song_id
           and l.student_id = (select public.current_profile_id())
           and l.deleted_at is null
      )
    )
  );

-- Grants as they were; restated because a function file carries its own.
revoke all on function public.song_difficulty_metrics() from public, anon;
revoke all on function public.song_card_for_student(uuid) from public, anon;
grant execute on function public.song_difficulty_metrics() to authenticated;
grant execute on function public.song_card_for_student(uuid) to authenticated;
