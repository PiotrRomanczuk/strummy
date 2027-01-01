/**
 * `songs.exercise_topic` and `songs.exercise_key`
 * (20261223100000_songs_exercise_topic_key.sql), on the real database:
 *  - the CHECK accepts every topic in EXERCISE_TOPICS and refuses another value,
 *  - a key must be a slug and is unique, a soft-deleted row included,
 *  - the columns follow the table's policies: a teacher sets them, a student
 *    reads them on an active song and cannot change them.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import {
  describeIfRls,
  RLS_TEST_PASSWORD,
  rlsRunId,
  seedTwoTeachers,
  signInAs,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { EXERCISE_TOPICS, ExerciseKeySchema } from '@/schemas/ExerciseTopicSchema';

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';

describeIfRls('songs.exercise_topic and songs.exercise_key', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let otherSongId: string;
  // Keys are unique in the whole table, so each run writes its own.
  const key = (name: string) =>
    `rls-${rlsRunId()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-${name}`;

  const setFields = (client: SupabaseClient, id: string, patch: Record<string, unknown>) =>
    client.from('songs').update(patch).eq('id', id).select('id, exercise_topic, exercise_key');

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('exercise-fields');
    otherSongId = await fx.seedSong('exercise-fields-other');
  });

  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each(EXERCISE_TOPICS)('accepts the topic %s', async (topic) => {
    const { data, error } = await setFields(fx.service, songId, { exercise_topic: topic });
    expect(error).toBeNull();
    expect(data?.[0]?.exercise_topic).toBe(topic);
  });

  it('refuses a topic outside the set', async () => {
    const { error } = await setFields(fx.service, songId, { exercise_topic: 'riffs' });
    expect(error?.code).toBe(CHECK_VIOLATION);
    expect(error?.message).toContain('songs_exercise_topic_check');
  });

  it.each(['Spider Walk', 'spider_walk', '-spider', 'spider--walk', '', 'a'.repeat(81)])(
    'refuses the key %p, as the schema does',
    async (bad) => {
      expect(ExerciseKeySchema.safeParse(bad).success).toBe(false);
      const { error } = await setFields(fx.service, songId, { exercise_key: bad });
      expect(error?.code).toBe(CHECK_VIOLATION);
    }
  );

  it('keeps a key unique, a soft-deleted row included', async () => {
    const taken = key('spider');
    expect(ExerciseKeySchema.safeParse(taken).success).toBe(true);
    expect((await setFields(fx.service, songId, { exercise_key: taken })).error).toBeNull();
    expect((await setFields(fx.service, otherSongId, { exercise_key: taken })).error?.code).toBe(
      UNIQUE_VIOLATION
    );

    const deleted = await setFields(fx.service, songId, { deleted_at: new Date().toISOString() });
    expect(deleted.error).toBeNull();
    expect((await setFields(fx.service, otherSongId, { exercise_key: taken })).error?.code).toBe(
      UNIQUE_VIOLATION
    );
    await setFields(fx.service, songId, { deleted_at: null });
  });

  it('lets a teacher set both fields and a student read them', async () => {
    const teacher = await signInAs(fx.teacherA.email, RLS_TEST_PASSWORD);
    const written = await setFields(teacher, otherSongId, {
      exercise_topic: 'scales',
      exercise_key: key('scale'),
    });
    expect(written.error).toBeNull();
    expect(written.data).toHaveLength(1);

    const student = await signInAs(fx.studentA1.email, RLS_TEST_PASSWORD);
    const read = await student
      .from('songs')
      .select('exercise_topic, exercise_key')
      .eq('id', otherSongId)
      .single();
    expect(read.error).toBeNull();
    expect(read.data).toEqual({ exercise_topic: 'scales', exercise_key: key('scale') });
  });

  it('does not let a student change them', async () => {
    const before = { exercise_topic: 'licks', exercise_key: key('student') };
    expect((await setFields(fx.service, otherSongId, before)).error).toBeNull();

    const student = await signInAs(fx.studentA1.email, RLS_TEST_PASSWORD);
    const attempt = await setFields(student, otherSongId, {
      exercise_topic: 'blues',
      exercise_key: key('hijack'),
    });
    expect(attempt.data ?? []).toHaveLength(0);

    const { data } = await fx.service
      .from('songs')
      .select('exercise_topic, exercise_key')
      .eq('id', otherSongId)
      .single();
    expect(data).toEqual(before);
  });
});
