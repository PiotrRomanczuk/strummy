/**
 * POST /api/repertoire/bulk on the real database: a teacher adds songs to
 * their own students' repertoire only, and the entry is always signed by the caller.
 *
 * @see app/api/repertoire/bulk/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { POST } from './route';

describeIfRls('/api/repertoire/bulk — own students only', () => {
  let fx: TwoTeacherFixture;
  let song: string;

  const add = async (entries: unknown[]) =>
    readResponse<{ success: number; failed: number; errors: { error: string }[] }>(
      await POST(apiRequest('/api/repertoire/bulk', { body: { entries } }))
    );
  const rows = async () => {
    const { data } = await fx.service
      .from('student_repertoire')
      .select('student_id, assigned_by')
      .eq('song_id', song);
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    song = await fx.seedSong('repertoire-bulk');
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('refuses an anonymous caller and a student; nothing is written', async () => {
    const entries = [{ student_id: fx.studentA1.id, song_id: song }];

    actAsAnonymous();
    expect((await add(entries)).status).toBe(401);
    await actAs(fx.studentA1);
    expect((await add(entries)).status).toBe(403);

    expect(await rows()).toEqual([]);
  });

  it("adds for the teacher's own student, refuses another teacher's, signs as the caller", async () => {
    await actAs(fx.teacherA);

    const { status, json } = await add([
      { student_id: fx.studentA1.id, song_id: song, assigned_by: fx.teacherB.id },
      { student_id: fx.studentB1.id, song_id: song },
    ]);

    expect(status).toBe(200);
    expect(json).toMatchObject({ success: 1, failed: 1, errors: [{ error: 'Forbidden' }] });
    expect(await rows()).toEqual([{ student_id: fx.studentA1.id, assigned_by: fx.teacherA.id }]);
  });
});
