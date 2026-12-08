-- Difficulty measured from the recording (OpenProject #2420): the song list filters by it for teachers and
-- students. `song_analyses` stays staff-only (RLS); this function is the one way a student reads from it, and it
-- returns only these derived numbers from `analysis -> 'metrics'` — never the chords, grid, rhythm or anything
-- else of the analysis. Students already read the whole `songs` catalog (`songs_select_active`), so the numbers
-- are returned for every non-deleted song that has them.
--
-- A value that is missing or not a JSON number comes back as null (the rules in
-- lib/music-theory/song-difficulty.ts treat null as "unknown" and leave the song out of that filter).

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
set search_path = public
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
  where public.current_profile_id() is not null
    and jsonb_typeof(x.m) = 'object';
$$;

revoke all on function public.song_difficulty_metrics() from public;
revoke all on function public.song_difficulty_metrics() from anon;
grant execute on function public.song_difficulty_metrics() to authenticated;
