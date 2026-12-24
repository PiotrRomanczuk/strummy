/**
 * When a practice session was logged (docs/PRD.md, 5.4; migration
 * 20261224152427). The same-day undo, the week chart, the streak and "last
 * practised" go by `created_at`, and the database writes it:
 *   - a signed-in user's new session is dated when it was logged, also when the
 *     request names another date;
 *   - the date of a session does not change; the rest of the session may.
 * The service role gives its own dates (seeds, imports), as the suites that
 * need an older session do.
 *
 * The moment of the insert is read from `updated_at`: nobody sends it, so the
 * column default holds that moment by the database's own clock.
 */

import { randomUUID } from 'node:crypto';

import {
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Session = { id: string; created_at: string; updated_at: string };

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();

describeIfRls('practice sessions — the database sets the date', () => {
  let fx: TwoTeacherFixture;

  /** The session as stored, read with the service role. */
  const stored = async (id: string): Promise<Session> => {
    const { data, error } = await fx.service
      .from('practice_sessions')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw new Error(`read practice_sessions failed: ${error.message}`);
    return data;
  };

  /** The user logs a session of their own; returns it as stored. */
  const log = async (user: SeededUser, values: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await user.client
      .from('practice_sessions')
      .insert({ id, student_id: user.id, duration_minutes: 10, ...values });
    expect(error).toBeNull();
    return stored(id);
  };

  /** A session of student A1 from three days ago, which the student reads. */
  const seedOlder = async () => {
    const id = await seedRow(fx.service, 'practice_sessions', {
      student_id: fx.studentA1.id,
      duration_minutes: 10,
      created_at: inDays(-3),
    });
    const { data } = await sessions().select('id').eq('id', id);
    expect(data).toEqual([{ id }]);
    return stored(id);
  };
  const sessions = () => fx.studentA1.client.from('practice_sessions');

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  // Sessions and repertoire rows go with the accounts and the songs.
  afterAll(async () => {
    await fx?.cleanup();
  }, 60_000);

  it.each<[who: string, date: string, user: () => SeededUser, days: number]>([
    ['a student', '200 days ago', () => fx.studentA1, -200],
    ['a student', 'in 30 days', () => fx.studentA1, 30],
    ['a teacher', 'yesterday', () => fx.teacherA, -1],
  ])(
    'a session %s logs with a date %s is dated when it was logged',
    async (_who, _date, user, days) => {
      const songId = await fx.seedSong('practice date');
      const session = await log(user(), { song_id: songId, created_at: inDays(days) });
      expect(session.created_at).toBe(session.updated_at);

      const { data: repertoire } = await fx.service
        .from('student_repertoire')
        .select('last_practiced_at')
        .eq('song_id', songId);
      expect(repertoire).toEqual([{ last_practiced_at: session.created_at }]);
    }
  );

  it.each([
    ['today', 0],
    ['an earlier day', -10],
    ['a later day', 10],
  ])('the date of a session does not change to %s', async (_when, days) => {
    const row = await seedOlder();
    const { error } = await sessions()
      .update({ created_at: inDays(days) })
      .eq('id', row.id);
    expect(error?.code).toBe('42501');
    expect(await stored(row.id)).toEqual(row);
  });

  it('the date of a session does not change when the whole session is sent again', async () => {
    const row = await seedOlder();
    const { error } = await sessions().upsert({ ...row, created_at: inDays(0) });
    expect(error?.code).toBe('42501');
    expect(await stored(row.id)).toEqual(row);
  });

  it('the rest of the session changes, with the date left out or sent back as it was', async () => {
    const row = await seedOlder();
    for (const changes of [
      { duration_minutes: 25 },
      { duration_minutes: 30, created_at: row.created_at },
    ]) {
      const { error } = await sessions().update(changes).eq('id', row.id);
      expect(error).toBeNull();
      const after = { ...row, ...changes, updated_at: expect.any(String) };
      expect(await stored(row.id)).toEqual(after);
    }
  });

  it('the service role gives a session its own date', async () => {
    const [first, second] = [inDays(-30), inDays(-20)];
    const id = await seedRow(fx.service, 'practice_sessions', {
      student_id: fx.studentA1.id,
      duration_minutes: 10,
      created_at: first,
    });
    expect(Date.parse((await stored(id)).created_at)).toBe(Date.parse(first));
    await updateRow(fx.service, 'practice_sessions', id, { created_at: second });
    expect(Date.parse((await stored(id)).created_at)).toBe(Date.parse(second));
  });
});
