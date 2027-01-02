/**
 * Whose repertoire entry a screen shows, on the real database. A teacher may read their pupils' rows, so "my entry"
 * has to name the viewer; and a deleted song keeps its row (the progress is kept) but is in nobody's repertoire.
 *
 * Then the numbers and lists on a song's page and in the songs list, and what they show when a query fails.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { logger } from '@/lib/logger';

import {
  getRelatedSongs,
  getSongLearners,
  getSongsLearnerSummaries,
  getSongUsageStats,
  getViewerRepertoireSongIds,
  getViewerSongEntry,
} from './song-detail-queries';
import { getStudentRepertoire } from './student-detail-queries';
import {
  getStudentHomeActivity,
  getStudentHomeRepertoire,
} from './student-home-repertoire-queries';

describeIfRls('whose repertoire entry it is', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  const song = { pupils: '', both: '', deleted: '' };

  const give = async (student: SeededUser, songId: string, current_status: string) => {
    const values = { student_id: student.id, song_id: songId };
    const entry = await seedRow(fx.service, 'student_repertoire', values);
    await updateRow(fx.service, 'student_repertoire', entry, { current_status });
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'song-detail-queries');
    for (const user of [fx.teacherA, fx.studentA1, admin]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    // Teacher A also takes lessons.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_student: true });

    for (const label of Object.keys(song) as (keyof typeof song)[]) {
      song[label] = await fx.seedSong(`own-entry-${label}`);
    }
    await give(fx.studentA1, song.pupils, 'mastered');
    await give(fx.studentA1, song.both, 'mastered');
    await give(fx.teacherA, song.both, 'started');
    await give(fx.studentA1, song.deleted, 'remembered');
    await updateRow(fx.service, 'songs', song.deleted, { deleted_at: new Date().toISOString() });
  }, 60_000);

  afterAll(async () => {
    // Repertoire and history go with the accounts and the songs.
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it("a teacher who is also a student sees their own entry, never a pupil's", async () => {
    await actAs(fx.teacherA);
    const { id } = fx.teacherA;

    expect(await getViewerSongEntry(song.both, id)).toMatchObject({ status: 'started' });
    expect(await getViewerSongEntry(song.pupils, id)).toBeNull();
    expect([...(await getViewerRepertoireSongIds(id))]).toEqual([song.both]);
  });

  it('the learners card names those who are learning and counts them', async () => {
    await actAs(fx.teacherA);

    const learners = await getSongLearners(song.pupils);
    expect(learners.map((learner) => learner.studentId)).toEqual([fx.studentA1.id]);
    expect(await getSongUsageStats(song.pupils)).toMatchObject({ assignedTo: 1, learning: 1 });
  });

  it.each([
    ['their teacher', () => fx.teacherA],
    ['the admin, who can still read the song', () => admin],
  ])("a deleted song is not on the student's page for %s", async (_who, reader) => {
    await actAs(reader());

    const listed = await getStudentRepertoire(fx.studentA1.id);
    expect(listed.map((entry) => entry.songId).sort()).toEqual([song.pupils, song.both].sort());
    expect(listed.map((entry) => entry.songTitle)).not.toContain('Untitled');
  });

  it("nor on the student's own home, in the list or in the feed", async () => {
    await actAs(fx.studentA1);

    const songs = await getStudentHomeRepertoire(fx.studentA1.id);
    expect(songs.map((entry) => entry.songId).sort()).toEqual([song.pupils, song.both].sort());
    const feed = await getStudentHomeActivity(fx.studentA1.id);
    expect(feed.filter((entry) => entry.kind === 'mastered')).toHaveLength(2);
    expect(feed.map((entry) => entry.object)).not.toContain('—');
  });
});

describeIfRls('the numbers and lists of a song', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let many: { id: string; userId: string }[] = [];
  /** `played`: three learners. `crowded`: nine. `unused`: none. */
  let played: string;
  let crowded: string;
  let unused: string;
  /** Whole minutes ago, as the database writes it. Not days: every run deletes test songs older than two hours. */
  const minutesAgo = (minutes: number) =>
    new Date(Date.now() - minutes * 60_000).toISOString().replace(/\.\d+Z$/, '+00:00');
  const PLAYED_SINCE = minutesAgo(30);
  const LAST_PLAYED = '2026-07-01T00:00:00+00:00';

  const give = async (studentId: string, songId: string, values: Record<string, unknown>) => {
    const key = { student_id: studentId, song_id: songId };
    const entry = await seedRow(fx.service, 'student_repertoire', key);
    await updateRow(fx.service, 'student_repertoire', entry, values);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'song-numbers');
    many = await Promise.all(
      Array.from({ length: 9 }, () => createRlsUser(fx.service, 'student', 'song-numbers'))
    );
    played = await fx.seedSong('numbers-played');
    crowded = await fx.seedSong('numbers-crowded');
    unused = await fx.seedSong('numbers-unused');

    await updateRow(fx.service, 'profiles', fx.studentA1.id, { full_name: 'RLS Pupil A' });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { full_name: 'RLS Pupil B' });
    await updateRow(fx.service, 'songs', played, { created_at: PLAYED_SINCE });
    await give(fx.studentA1.id, played, {
      current_status: 'mastered',
      total_practice_minutes: 20,
      last_practiced_at: LAST_PLAYED,
    });
    await give(fx.studentB1.id, played, { current_status: 'started', total_practice_minutes: 90 });
    await give(many[0].id, played, { current_status: 'to_learn' });
    // Unequal numbers of each, so that two values swapped change the average.
    const stages = ['remembered', 'remembered', 'with_author'];
    for (const [i, { id }] of many.entries()) {
      const current_status = stages[i] ?? 'started';
      await give(id, crowded, { current_status, total_practice_minutes: i });
    }
    for (const lesson of [fx.lessonA, fx.lessonB]) {
      await seedRow(fx.service, 'lesson_songs', { lesson_id: lesson.id, song_id: played });
    }
  }, 90_000);

  beforeEach(() => actAs(admin));

  // Repertoire, history and lesson rows go with the accounts and the songs.
  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin, ...many]);
  });

  it('counts who has the song, who is learning it, its lessons and the average progress', async () => {
    expect(await getSongUsageStats(played)).toEqual({
      assignedTo: 3,
      learning: 2,
      usedInLessons: 2,
      inLibrarySince: PLAYED_SINCE,
      // (100 + 25 + 0) / 3 = 41.67
      avgMastery: 42,
    });
    expect(await getSongUsageStats(unused)).toMatchObject({
      assignedTo: 0,
      learning: 0,
      usedInLessons: 0,
      avgMastery: 0,
    });
  });

  it("a teacher's numbers hold their own pupils and lessons only", async () => {
    await actAs(fx.teacherA);
    expect(await getSongUsageStats(played)).toMatchObject({
      assignedTo: 1,
      learning: 1,
      usedInLessons: 1,
      avgMastery: 100,
    });
    expect((await getSongLearners(played)).map((l) => l.studentId)).toEqual([fx.studentA1.id]);
    expect(await getSongsLearnerSummaries([played])).toEqual({
      [played]: { count: 1, avgMastery: 100 },
    });
  });

  it('lists the learners, most practice first, without those who only want to learn it', async () => {
    const learners = await getSongLearners(played);
    expect(learners).toEqual([
      {
        studentId: fx.studentB1.id,
        fullName: 'RLS Pupil B',
        email: fx.studentB1.email,
        status: 'started',
        totalPracticeMinutes: 90,
        lastPracticedAt: null,
      },
      {
        studentId: fx.studentA1.id,
        fullName: 'RLS Pupil A',
        email: fx.studentA1.email,
        status: 'mastered',
        totalPracticeMinutes: 20,
        lastPracticedAt: LAST_PLAYED,
      },
    ]);
  });

  it('a learner without a name, an address or minutes: empty, and 0 minutes', async () => {
    const songId = await fx.seedSong('numbers-empty');
    const nameless = many[8].id;
    await updateRow(fx.service, 'profiles', nameless, { full_name: null, email: null });
    await give(nameless, songId, { current_status: 'started', total_practice_minutes: null });

    expect(await getSongLearners(songId)).toEqual([
      {
        studentId: nameless,
        fullName: null,
        email: null,
        status: 'started',
        totalPracticeMinutes: 0,
        lastPracticedAt: null,
      },
    ]);
    expect(await getViewerSongEntry(songId, nameless)).toMatchObject({ totalPracticeMinutes: 0 });
  });

  it('lists the first eight learners, or as many as asked for', async () => {
    const byMinutes = many.map(({ id }) => id).reverse();
    const listed = async (limit?: number) =>
      (await getSongLearners(crowded, limit)).map((learner) => learner.studentId);

    expect(await listed()).toEqual(byMinutes.slice(0, 8));
    expect(await listed(3)).toEqual(byMinutes.slice(0, 3));
  });

  it('sums up each song of a list: learners and rounded progress, nothing for a song without any', async () => {
    expect(await getSongsLearnerSummaries([played, crowded, unused])).toEqual({
      // (100 + 25) / 2 = 62.5
      [played]: { count: 2, avgMastery: 63 },
      // (2 * 50 + 75 + 6 * 25) / 9 = 36.1
      [crowded]: { count: 9, avgMastery: 36 },
    });
  });

  it('does not ask the database about an empty list, or what is related to a song without a level', async () => {
    const request = jest.spyOn(global, 'fetch');
    try {
      expect(await getSongsLearnerSummaries([])).toEqual({});
      expect(await getRelatedSongs(played, null)).toEqual([]);
      expect(request).not.toHaveBeenCalled();
    } finally {
      request.mockRestore();
    }
  });

  describe('related songs', () => {
    const id = {} as Record<'open' | 'a' | 'b' | 'c' | 'd' | 'deleted' | 'harder', string>;
    const related = (level: string | null, limit?: number) =>
      withOnlyRows('songs', Object.values(id), () => getRelatedSongs(id.open, level, limit));

    beforeAll(async () => {
      // `minutes` ago it was added. Not in the order they are written, so only created_at gives the answer.
      const SONGS: Record<keyof typeof id, { minutes: number } & Record<string, unknown>> = {
        open: { minutes: 15 },
        a: { minutes: 13, author: 'RLS', key: 'Am' },
        b: { minutes: 11 },
        c: { minutes: 14 },
        d: { minutes: 12 },
        deleted: { minutes: 10, deleted_at: '2026-02-01T00:00:00Z' },
        harder: { minutes: 9, level: 'advanced' },
      };
      for (const label of Object.keys(SONGS) as (keyof typeof id)[]) {
        const { minutes, ...values } = SONGS[label];
        id[label] = await fx.seedSong(`related-${label}`);
        const created_at = minutesAgo(minutes);
        await updateRow(fx.service, 'songs', id[label], {
          level: 'beginner',
          created_at,
          ...values,
        });
      }
    });

    it('are the three newest others of the same level, never a deleted one', async () => {
      expect((await related('beginner')).map((song) => song.id)).toEqual([id.b, id.d, id.a]);
      expect((await related('advanced')).map((song) => song.id)).toEqual([id.harder]);
    });

    it('are as many as asked for, with title, author and key, empty where the song has none', async () => {
      const songs = await related('beginner', 10);
      expect(songs.map((song) => song.id)).toEqual([id.b, id.d, id.a, id.c]);
      expect(songs[0]).toEqual({
        id: id.b,
        title: expect.stringContaining('related-b'),
        author: null,
        songKey: null,
      });
      expect(songs[2]).toEqual({
        id: id.a,
        title: expect.stringContaining('related-a'),
        author: 'RLS',
        songKey: 'Am',
      });
    });
  });

  describe("the student's own entry", () => {
    const OWN_PICK = { added_by_student: true, current_status: 'to_learn' };

    it('shows a song they only want to learn, which they can take off again', async () => {
      const songId = await fx.seedSong('entry-own-pick');
      await give(fx.studentA1.id, songId, OWN_PICK);
      await actAs(fx.studentA1);

      expect(await getViewerSongEntry(songId, fx.studentA1.id)).toEqual({
        status: 'to_learn',
        totalPracticeMinutes: 0,
        addedByStudent: true,
        isRemovable: true,
      });
    });

    it.each([
      ['given by a teacher', { added_by_student: false }],
      ['already started', { current_status: 'started' }],
      ['already practised', { practice_session_count: 2 }],
      ['with minutes of practice', { total_practice_minutes: 5 }],
    ])('cannot be taken off when %s', async (what, values) => {
      const songId = await fx.seedSong(`entry-${what.replaceAll(' ', '-')}`);
      await give(fx.studentA1.id, songId, { ...OWN_PICK, ...values });
      await actAs(fx.studentA1);

      const entry = await getViewerSongEntry(songId, fx.studentA1.id);
      expect(entry).toMatchObject({ isRemovable: false });
      expect(entry?.totalPracticeMinutes).toBe(
        'total_practice_minutes' in values ? values.total_practice_minutes : 0
      );
    });
  });

  /** The page still opens: the part that failed is empty and the log says which one it was. */
  describe('when a query fails', () => {
    let warn: jest.SpyInstance;
    beforeEach(() => {
      warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    });
    afterEach(() => warn.mockRestore());

    const logged = (what: string) =>
      expect(warn.mock.calls).toEqual([
        [`[song-detail-queries] ${what}`, { error: expect.any(String), code: 'XX000' }],
      ]);

    it.each<[string, () => Promise<unknown>, unknown, string, string]>([
      ['the learners', () => getSongLearners(played), [], 'student_repertoire', 'learners error'],
      [
        'the summaries of a list',
        () => getSongsLearnerSummaries([played]),
        {},
        'student_repertoire',
        'learner summaries error',
      ],
      [
        "the student's own entry",
        () => getViewerSongEntry(played, fx.studentA1.id),
        null,
        'student_repertoire',
        'viewer entry error',
      ],
      [
        "the songs in the student's repertoire",
        () => getViewerRepertoireSongIds(fx.studentA1.id),
        new Set(),
        'student_repertoire',
        'viewer repertoire ids error',
      ],
      ['related songs', () => getRelatedSongs(played, 'beginner'), [], 'songs', 'related error'],
    ])('%s: empty', async (_what, read, empty, table, message) => {
      expect(await withFailingRequest({ table }, read)).toEqual(empty);
      logged(message);
    });

    it('the numbers lose only the part that failed', async () => {
      const stats = (table: string, method = 'GET') =>
        withFailingRequest({ table, method }, () => getSongUsageStats(played));

      expect(await stats('student_repertoire')).toEqual({
        assignedTo: 0,
        learning: 0,
        avgMastery: 0,
        usedInLessons: 2,
        inLibrarySince: PLAYED_SINCE,
      });
      logged('usage stats — repertoire error');

      warn.mockClear();
      expect(await stats('lesson_songs', 'HEAD')).toMatchObject({
        assignedTo: 3,
        usedInLessons: 0,
      });
      expect(warn.mock.calls).toEqual([
        ['[song-detail-queries] usage stats — lessons error', expect.anything()],
      ]);

      expect(await stats('songs')).toMatchObject({ assignedTo: 3, inLibrarySince: null });
    });
  });
});
