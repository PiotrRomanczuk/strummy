/**
 * What the repertoire actions read, on the real database, and the songs a
 * student picks for themselves: each person gets the repertoire of their own
 * (or their student's), another teacher an empty one.
 *
 * @see app/actions/repertoire.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  addSongToMyRepertoireAction,
  getStudentRepertoireAction,
  getStudentSongProgressAction,
  removeSongFromMyRepertoireAction,
  searchSongsForRepertoireAction,
} from './repertoire';

describeIfRls('repertoire actions — what they read', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  const song = { first: '', second: '', urgent: '', free: '', draft: '', binned: '' };

  const repertoire = async () => {
    const answer = await getStudentRepertoireAction(fx.studentA1.id);
    if ('error' in answer) throw new Error(answer.error);
    return answer.data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'repertoire');
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
    for (const key of Object.keys(song) as (keyof typeof song)[]) {
      song[key] = await fx.seedSong(`repertoire ${key}`);
    }
    await updateRow(fx.service, 'songs', song.draft, { is_draft: true });
    await updateRow(fx.service, 'songs', song.binned, { deleted_at: new Date().toISOString() });
    const add = (song_id: string, row: Record<string, unknown>) =>
      seedRow(fx.service, 'student_repertoire', { student_id: fx.studentA1.id, song_id, ...row });
    await add(song.second, { sort_order: 2 });
    await add(song.first, {
      sort_order: 1,
      current_status: 'started',
      total_practice_minutes: 45,
      self_rating: 3,
      last_practiced_at: '2026-07-01T00:00:00Z',
    });
    await add(song.urgent, { sort_order: 9, priority: 'high' });
    // Teacher B has a repertoire to read as well: an empty answer about A1 is not for want of rows.
    await add(song.first, { student_id: fx.studentB1.id });
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    const removed = admin && (await fx.service.auth.admin.deleteUser(admin.userId));
    if (removed?.error) failures.push(`admin: ${removed.error.message}`);
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  // Known fault: the priority is sorted as text. That is right for these two, but 'archived' would
  // come before 'high' and 'low' before 'normal'. No page sets a priority yet.
  // A wrong order is noticed here. A query that asks for none inside a priority may not be: the
  // database's index can happen to give the same one.
  it('the list holds each song, high priority before normal, then in the order set by hand', async () => {
    for (const user of [fx.teacherA, fx.studentA1]) {
      await actAs(user);
      const rows = await repertoire();
      expect(rows.map((row) => row.song_id)).toEqual([song.urgent, song.first, song.second]);
      expect(rows.map((row) => row.song.id)).toEqual(rows.map((row) => row.song_id));
      expect(rows[0].song.title).toContain('repertoire urgent');
    }
  });

  it('another teacher reads neither the list nor the progress', async () => {
    await actAs(fx.teacherB);
    expect(await repertoire()).toEqual([]);
    expect(await getStudentSongProgressAction(fx.studentA1.id)).toEqual({ progressMap: {} });
  });

  it('the progress is keyed by song', async () => {
    await actAs(fx.teacherA);
    const answer = await getStudentSongProgressAction(fx.studentA1.id);
    if ('error' in answer) throw new Error(answer.error);
    expect(Object.keys(answer.progressMap).sort()).toEqual(
      [song.first, song.second, song.urgent].sort()
    );
    expect(answer.progressMap[song.first]).toEqual({
      current_status: 'started',
      last_practiced_at: '2026-07-01T00:00:00+00:00',
      total_practice_minutes: 45,
      self_rating: 3,
    });
  });

  it('songs to add: neither those already in the repertoire, nor drafts, nor deleted ones', async () => {
    /** Of this suite's songs; the newest come first, so they are never cut off. */
    const offeredFor = async (studentId: string) => {
      const answer = await searchSongsForRepertoireAction('', studentId);
      if ('error' in answer) throw new Error(answer.error);
      const mine = answer.data.filter((row) => Object.values(song).includes(row.id));
      return mine.map((row) => row.id).sort();
    };

    // The read policy shows an admin the deleted song too: only the query leaves it out.
    for (const user of [fx.teacherA, admin]) {
      await actAs(user);
      expect(await offeredFor(fx.studentA1.id)).toEqual([song.free]);
    }
    // Student B1 has the first one only; what A1 plays hides nothing from them.
    await actAs(fx.teacherB);
    const forB1 = [song.second, song.urgent, song.free];
    expect(await offeredFor(fx.studentB1.id)).toEqual([...forB1].sort());
    // About another teacher's student the answer tells nothing: every song is offered.
    expect(await offeredFor(fx.studentA1.id)).toEqual([...forB1, song.first].sort());
  });

  it('a student picks a song, twice without harm, and drops it; an assigned one stays', async () => {
    const picked = async () => {
      const { data, error } = await fx.service
        .from('student_repertoire')
        .select('student_id, added_by_student')
        .eq('song_id', song.free);
      if (error) throw new Error(`read student_repertoire failed: ${error.message}`);
      return data;
    };
    const entry = { status: 'to_learn', addedByStudent: true, isRemovable: true };

    await actAs(fx.studentA1);
    expect(await addSongToMyRepertoireAction(song.free)).toEqual({ success: true, entry });
    expect(await addSongToMyRepertoireAction(song.free)).toEqual({ success: true, entry });
    expect(await picked()).toEqual([{ student_id: fx.studentA1.id, added_by_student: true }]);
    expect(await removeSongFromMyRepertoireAction(song.free)).toEqual({ success: true });
    expect(await picked()).toEqual([]);

    expect(await removeSongFromMyRepertoireAction(song.second)).toEqual({
      error: 'This song can no longer be removed',
    });
    expect((await repertoire()).map((row) => row.song_id)).toContain(song.second);
  });
});
