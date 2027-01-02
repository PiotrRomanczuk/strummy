/**
 * Deleting a song from its page (`deleteSong` → `soft_delete_song_with_cascade`): which lessons hold it back, what
 * goes with it and what stays. The song itself is only marked as deleted; the links to lessons go; a student's
 * repertoire entry is switched off but keeps its stage, minutes and history; homework keeps pointing at the song.
 *
 * Who may delete through the API is in app/api/song/bulk/route.rls.test.ts and __tests__/baseline-grants.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { addSongToMyRepertoireAction, getStudentRepertoireAction } from '@/app/actions/repertoire';
import { deleteSong } from '@/app/actions/songs';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';

import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';
import { withFailingRequest } from './failing-request';

const HELD_BACK = 'Cannot delete song with active lesson assignments';
const GONE = 'Song not found or already deleted';
const NOT_YOURS = 'Only the teacher who added the song or an admin can delete it';
const USED_BY_OTHERS = 'Another teacher uses this song';

describeIfRls('deleting a song — what holds it back, what goes, what stays', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  const lesson = (values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS song delete lesson',
      scheduled_at: '2026-01-15T10:00:00Z',
      status: 'COMPLETED',
      ...values,
    });
  const putInLesson = (lessonId: string, songId: string, status = 'to_learn') =>
    seedRow(fx.service, 'lesson_songs', { lesson_id: lessonId, song_id: songId, status });

  /** Rows of one song in a table, read with the service role. */
  const rows = async (table: string, songId: string, columns: string) => {
    const { data, error } = await fx.service.from(table).select(columns).eq('song_id', songId);
    if (error) throw new Error(`read ${table} failed: ${error.message}`);
    return data as unknown as Record<string, unknown>[];
  };
  const isDeleted = async (songId: string) => {
    const { data } = await fx.service.from('songs').select('deleted_at').eq('id', songId).single();
    return data?.deleted_at != null;
  };
  const sees = async (user: SeededUser, songId: string) => {
    const { data } = await user.client.from('songs').select('id').eq('id', songId);
    return (data ?? []).length === 1;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `song-delete-${Date.now()}`, {
      is_development: false,
    });
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    // Lessons, homework, repertoire and history go with the accounts and the songs.
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it.each([
    ['a scheduled lesson', { status: 'SCHEDULED' }],
    ['a lesson in progress', { status: 'IN_PROGRESS' }],
  ])('%s holds the song back, and nothing changes', async (_which, values) => {
    const song = await fx.seedSong(`delete-held-${values.status}`);
    await putInLesson(await lesson(values), song, 'started');
    await actAs(fx.teacherA);

    expect(await deleteSong(song)).toEqual({ success: false, error: HELD_BACK });

    expect(await isDeleted(song)).toBe(false);
    expect(await rows('lesson_songs', song, 'status')).toEqual([{ status: 'started' }]);
    expect(await rows('student_repertoire', song, 'is_active')).toEqual([{ is_active: true }]);
  });

  it.each(['SCHEDULED', 'COMPLETED'])(
    "another teacher's lesson (%s) keeps the author from deleting it",
    async (status) => {
      const song = await fx.seedSong(`delete-other-lesson-${status}`);
      const pair = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
      await putInLesson(await lesson({ ...pair, status }), song);
      await actAs(fx.teacherA);

      expect(await deleteSong(song)).toEqual({ success: false, error: USED_BY_OTHERS });
      expect(await isDeleted(song)).toBe(false);
      expect(await rows('lesson_songs', song, 'status')).toHaveLength(1);
    }
  );

  it("so does another teacher's homework, until it is deleted", async () => {
    const song = await fx.seedSong('delete-other-homework');
    const homework = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentB1.id,
      title: 'RLS homework of another teacher',
      song_id: song,
    });
    await actAs(fx.teacherA);
    expect(await deleteSong(song)).toEqual({ success: false, error: USED_BY_OTHERS });

    const deleted = { deleted_at: new Date().toISOString() };
    await fx.service.from('assignments').update(deleted).eq('id', homework);
    expect(await deleteSong(song)).toEqual({ success: true });
  });

  it("so does the repertoire of another teacher's student; an admin still can", async () => {
    const song = await fx.seedSong('delete-other-repertoire');
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentB1.id,
      song_id: song,
    });
    await actAs(fx.teacherA);
    expect(await deleteSong(song)).toEqual({ success: false, error: USED_BY_OTHERS });
    expect(await rows('student_repertoire', song, 'is_active')).toEqual([{ is_active: true }]);

    await actAs(admin);
    expect(await deleteSong(song)).toEqual({ success: true });
    expect(await rows('student_repertoire', song, 'is_active')).toEqual([{ is_active: false }]);
  });

  it('a student, a visitor and a demo account are turned away, and a failed call is reported', async () => {
    const song = await fx.seedSong('delete-refused');
    await actAs(fx.studentA1);
    expect(await deleteSong(song)).toEqual({ success: false, error: 'Unauthorized' });
    actAsAnonymous();
    expect(await deleteSong(song)).toEqual({ success: false, error: 'Unauthorized' });

    await actAs(fx.teacherA);
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: true });
    const demo = await deleteSong(song);
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    expect(demo).toEqual({ success: false, error: TEST_ACCOUNT_MUTATION_ERROR });

    const failing = { method: 'POST', table: 'rpc/soft_delete_song_with_cascade' };
    expect(await withFailingRequest(failing, () => deleteSong(song))).toEqual({
      success: false,
      error: 'Failed to delete song',
    });
    expect(await isDeleted(song)).toBe(false);

    revalidatedPaths.length = 0;
    expect(await deleteSong(song)).toEqual({ success: true });
    expect(revalidatedPaths).toEqual(['/dashboard/songs']);
  });

  it.each([
    ['another teacher added', () => fx.teacherB.id],
    ['nobody is named as the author of', () => null],
  ])('a teacher cannot delete a song %s', async (_whose, authorId) => {
    const song = await fx.seedSong('delete-not-yours', authorId());
    await actAs(fx.teacherA);

    expect(await deleteSong(song)).toEqual({ success: false, error: NOT_YOURS });
    // Naming the author in the call changes nothing: the signed-in account counts.
    const spoofed = await fx.teacherA.client.rpc('soft_delete_song_with_cascade', {
      song_uuid: song,
      user_uuid: fx.teacherB.userId,
    });
    expect(spoofed.data).toEqual({ success: false, error: NOT_YOURS });
    expect(await isDeleted(song)).toBe(false);
  });

  it.each([
    ['a finished lesson', { status: 'COMPLETED' }],
    ['a cancelled lesson', { status: 'CANCELLED' }],
    [
      'a scheduled lesson that was deleted',
      { status: 'SCHEDULED', deleted_at: '2026-01-16T00:00:00Z' },
    ],
  ])('%s does not hold it back; its link to the song goes', async (_which, values) => {
    const song = await fx.seedSong(`delete-free-${values.status}`);
    const other = await fx.seedSong(`delete-free-neighbour-${values.status}`);
    const lessonId = await lesson(values);
    await putInLesson(lessonId, song);
    await putInLesson(lessonId, other);
    await actAs(fx.teacherA);

    expect(await deleteSong(song)).toEqual({ success: true });

    expect(await isDeleted(song)).toBe(true);
    expect(await rows('lesson_songs', song, 'id')).toEqual([]);
    // The lesson's other song is not touched.
    expect(await isDeleted(other)).toBe(false);
    expect(await rows('lesson_songs', other, 'lesson_id')).toEqual([{ lesson_id: lessonId }]);
    expect(await rows('student_repertoire', other, 'is_active')).toEqual([{ is_active: true }]);
  });

  it("an admin's delete switches off every student's repertoire entry but keeps the work in it", async () => {
    const song = await fx.seedSong('delete-repertoire');
    for (const [student, current_status] of [
      [fx.studentA1, 'remembered'],
      [fx.studentB1, 'mastered'],
    ] as const) {
      const values = { student_id: student.id, song_id: song, total_practice_minutes: 90 };
      const entry = await seedRow(fx.service, 'student_repertoire', values);
      await updateRow(fx.service, 'student_repertoire', entry, { current_status });
    }
    const homework = await seedRow(fx.service, 'assignments', {
      title: 'RLS practise the deleted song',
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      song_id: song,
    });
    const columns = 'student_id, current_status, total_practice_minutes, is_active';
    const before = await rows('student_repertoire', song, columns);
    await actAs(admin);

    expect(await deleteSong(song)).toEqual({ success: true });

    const after = await rows('student_repertoire', song, columns);
    expect(after).toHaveLength(2);
    expect(after).toEqual(
      expect.arrayContaining(before.map((entry) => ({ ...entry, is_active: false })))
    );
    const stages = (await rows('song_status_history', song, 'new_status')).map((h) => h.new_status);
    expect(stages.sort()).toEqual(['mastered', 'remembered']);
    expect(await rows('assignments', song, 'id')).toEqual([{ id: homework }]);
  });

  describe('afterwards', () => {
    let song: string;

    beforeAll(async () => {
      song = await fx.seedSong('delete-afterwards');
      await seedRow(fx.service, 'student_repertoire', {
        student_id: fx.studentA1.id,
        song_id: song,
      });
      await actAs(fx.studentA1);
      const listed = await getStudentRepertoireAction(fx.studentA1.id);
      if (!('data' in listed) || !listed.data.some((entry) => entry.song_id === song)) {
        throw new Error('the student should list the song before it is deleted');
      }
      await actAs(fx.teacherA);
      const deleted = await deleteSong(song);
      if (!deleted.success) throw new Error(`delete failed: ${deleted.error}`);
    }, 30_000);

    it('neither the teachers nor the students see the song', async () => {
      for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
        expect([user.email, await sees(user, song)]).toEqual([user.email, false]);
      }
    });

    it("it is not in the student's repertoire list", async () => {
      await actAs(fx.studentA1);
      const listed = await getStudentRepertoireAction(fx.studentA1.id);
      expect(listed).toHaveProperty('data');
      expect('data' in listed && listed.data.map((entry) => entry.song_id)).not.toContain(song);
    });

    it('no student can pick it: not the one who had it, not one who never did', async () => {
      const before = await rows('student_repertoire', song, 'student_id, is_active');

      for (const student of [fx.studentA1, fx.studentB1]) {
        await actAs(student);
        expect(await addSongToMyRepertoireAction(song)).toHaveProperty('error');
      }

      expect(await rows('student_repertoire', song, 'student_id, is_active')).toEqual(before);
      expect(before).toEqual([{ student_id: fx.studentA1.id, is_active: false }]);
    });

    it('deleting it again says it is already gone', async () => {
      await actAs(fx.teacherA);
      expect(await deleteSong(song)).toEqual({ success: false, error: GONE });
    });
  });
});
