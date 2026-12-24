/**
 * Whose repertoire entry a screen shows, on the real database. A teacher may read their pupils' rows, so "my entry"
 * has to name the viewer; and a deleted song keeps its row (the progress is kept) but is in nobody's repertoire.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import {
  getSongLearners,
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
