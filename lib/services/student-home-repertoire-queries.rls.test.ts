/**
 * The lower half of a student's home on the real database: their songs with key, capo and practice time, and what
 * happened lately, newest first. That a deleted song is in neither is in song-detail-queries.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import {
  getStudentHomeActivity,
  getStudentHomeRepertoire,
} from './student-home-repertoire-queries';

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

describeIfRls("the student's home — songs and recent activity", () => {
  let fx: TwoTeacherFixture;
  const title = { first: rlsSongTitle('home first'), second: rlsSongTitle('home second') };
  const song = { first: '', second: '' };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const values = { author: 'RLS', key: 'Em', capo_fret: 2 };
    song.first = await seedRow(fx.service, 'songs', { ...values, title: title.first });
    song.second = await seedRow(fx.service, 'songs', { ...values, title: title.second });

    const student_id = fx.studentA1.id;
    const first = await seedRow(fx.service, 'student_repertoire', {
      student_id,
      song_id: song.first,
      total_practice_minutes: 30,
      last_practiced_at: inDays(-1),
    });
    await seedRow(fx.service, 'student_repertoire', {
      student_id,
      song_id: song.second,
      preferred_key: 'Am',
      capo_fret: 0,
    });
    await updateRow(fx.service, 'student_repertoire', first, { current_status: 'started' });
    await updateRow(fx.service, 'student_repertoire', first, { current_status: 'mastered' });

    const given = { teacher_id: fx.teacherA.id, student_id };
    await seedRow(fx.service, 'assignments', {
      ...given,
      title: 'RLS home with a song',
      song_id: song.second,
      created_at: inDays(1),
    });
    await seedRow(fx.service, 'assignments', {
      ...given,
      title: 'RLS home without one',
      created_at: inDays(-3),
    });
    await seedRow(fx.service, 'practice_sessions', {
      student_id,
      duration_minutes: 25,
      created_at: inDays(-2),
    });
  }, 60_000);

  // Before every test: each reads as the student whose home it is.
  beforeEach(() => actAs(fx.studentA1));

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('songs').delete().in('id', Object.values(song).filter(Boolean));
    // Homework, practice, repertoire and history go with the accounts.
    await fx.cleanup();
  });

  it("lists the songs, last practised first; the student's own key and capo win, capo 0 included", async () => {
    expect(await getStudentHomeRepertoire(fx.studentA1.id)).toEqual([
      {
        songId: song.first,
        title: title.first,
        author: 'RLS',
        musicalKey: 'Em',
        capo: 2,
        status: 'mastered',
        minutes: 30,
        lastPracticedAt: expect.any(String),
      },
      {
        songId: song.second,
        title: title.second,
        author: 'RLS',
        musicalKey: 'Am',
        capo: 0,
        status: 'to_learn',
        minutes: 0,
        lastPracticedAt: null,
      },
    ]);
  });

  it('merges homework, song stages and practice into one feed, newest first', async () => {
    const feed = await getStudentHomeActivity(fx.studentA1.id);

    expect(feed.map(({ kind, object, stage }) => [kind, object, stage])).toEqual([
      ['assignment', title.second, null],
      ['mastered', title.first, 'mastered'],
      ['stage', title.first, 'started'],
      ['practice', '25', null],
      ['assignment', 'RLS home without one', null],
    ]);
  });

  it('shows no more than asked for', async () => {
    const feed = await getStudentHomeActivity(fx.studentA1.id, 2);
    expect(feed.map(({ kind }) => kind)).toEqual(['assignment', 'mastered']);
  });

  it('is empty for somebody else', async () => {
    await actAs(fx.studentB1);
    expect(await getStudentHomeRepertoire(fx.studentA1.id)).toEqual([]);
    expect(await getStudentHomeActivity(fx.studentA1.id)).toEqual([]);
  });

  it('a failed read throws for the songs and leaves the activity feed empty', async () => {
    await actAs(fx.studentB1);
    await expect(getStudentHomeRepertoire('not an id')).rejects.toThrow(
      'Could not load the repertoire'
    );
    expect(await getStudentHomeActivity('not an id')).toEqual([]);
  });
});
