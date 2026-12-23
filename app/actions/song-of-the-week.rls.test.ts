/**
 * addSotwToRepertoire on the real database: a student puts the song of the
 * week into their own repertoire, once; nobody else gets a row.
 *
 * @see app/actions/song-of-the-week.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { addSotwToRepertoire } from './song-of-the-week';

describeIfRls('addSotwToRepertoire — the student adds the pick to their own repertoire', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songId: string;
  let previousActive: string[] = [];

  const entries = async (studentId: string) => {
    const { data } = await fx.service
      .from('student_repertoire')
      .select('student_id, added_by_student, current_status')
      .eq('song_id', songId)
      .eq('student_id', studentId);
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `sotw-add-${Date.now()}`);
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    songId = await fx.seedSong('sotw-add');
    // The dev stack is shared: remember the real pick and give it back afterwards.
    const { data } = await fx.service.from('song_of_the_week').select('id').eq('is_active', true);
    previousActive = (data ?? []).map((row) => row.id);
    const { error } = await admin.client.rpc('set_song_of_the_week', { p_song_id: songId });
    if (error) throw new Error(`set_song_of_the_week failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('song_of_the_week').delete().eq('song_id', songId);
    if (previousActive.length > 0) {
      await fx.service
        .from('song_of_the_week')
        .update({ is_active: true })
        .in('id', previousActive);
    }
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('refuses a teacher and writes nothing', async () => {
    await actAs(fx.teacherA);

    expect(await addSotwToRepertoire()).toEqual({
      error: 'Unauthorized — student access required',
    });
    expect(await entries(fx.teacherA.id)).toEqual([]);
  });

  it('adds the pick for the student, and a second click keeps one entry', async () => {
    await actAs(fx.studentA1);

    const first = await addSotwToRepertoire();
    const second = await addSotwToRepertoire();

    expect(first).toEqual({ success: true, id: expect.any(String) });
    expect(second).toEqual(first);
    expect(await entries(fx.studentA1.id)).toEqual([
      { student_id: fx.studentA1.id, added_by_student: true, current_status: 'to_learn' },
    ]);
    expect(await entries(fx.studentB1.id)).toEqual([]);
  });
});
