-- 2026-12-23 — songs.exercise_topic + songs.exercise_key: exercises kept in the
-- repo as data.
--
-- An exercise is a songs row with category 'Ćwiczenia' and its tab in
-- tab_notation. Two things were missing:
--   * a topic the teacher can filter by when picking an exercise for a
--     homework step (warm-up, scales, blues, ...);
--   * a stable key, so the script that loads the repo's own exercises finds
--     the row it wrote last time even after a teacher renamed it.
--
-- Both are additive and nullable: the running code ignores them, and every
-- existing row keeps null. Policies and grants are untouched: the columns
-- follow the table's (staff write, signed-in users read active rows).

alter table public.songs add column if not exists exercise_topic text;
alter table public.songs add column if not exists exercise_key text;

-- Closed set, kept as text + CHECK (not an enum) so a value can be added by a
-- one-line migration. Mirrored by EXERCISE_TOPICS in schemas/ExerciseTopicSchema.ts.
alter table public.songs drop constraint if exists songs_exercise_topic_check;
alter table public.songs add constraint songs_exercise_topic_check
  check (
    exercise_topic is null
    or exercise_topic in (
      'warmup', 'scales', 'chords_rhythm', 'blues', 'licks', 'etudes', 'technique', 'styles'
    )
  );

-- A key is a short slug (at most 80 characters) written by the loader, never
-- by hand in the app. A copy of an exercise made in the app gets no key.
alter table public.songs drop constraint if exists songs_exercise_key_format_check;
alter table public.songs add constraint songs_exercise_key_format_check
  check (
    exercise_key is null
    or (exercise_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(exercise_key) <= 80)
  );

-- One row per key, soft-deleted rows included: an exercise a teacher deleted
-- must stay deleted on the next load instead of coming back as a second row.
create unique index if not exists ux_songs_exercise_key
  on public.songs (exercise_key)
  where exercise_key is not null;

-- The picker filters active exercises by topic.
create index if not exists ix_songs_exercise_topic
  on public.songs (exercise_topic)
  where exercise_topic is not null and deleted_at is null;

comment on column public.songs.exercise_topic is
  'Topic of an exercise (category Ćwiczenia): warmup, scales, chords_rhythm, blues, licks, etudes, technique, styles. Null for songs.';
comment on column public.songs.exercise_key is
  'Stable slug of an exercise loaded from the repo; the loader finds its row by it. Null for rows made in the app.';
