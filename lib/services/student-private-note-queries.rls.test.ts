/**
 * The teacher's "Goals / notes" on the student card (#3744), read under real
 * sessions on the dev stack: staff see it, the student does not (RLS, #1096),
 * and a blank note reads as none.
 */
import '@/tests/helpers/no-log-persist';

import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { getStudentPrivateNote } from './student-private-note-queries';

jest.mock('server-only', () => ({}));

describeIfRls('getStudentPrivateNote', () => {
  let fx: TwoTeacherFixture;

  const writeNote = async (profileId: string, notes: string) => {
    const { error } = await fx.service
      .from('student_private_notes')
      .upsert({ profile_id: profileId, notes }, { onConflict: 'profile_id' });
    if (error) throw new Error(`seed note failed: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (fx) {
      await fx.service.from('student_private_notes').delete().eq('profile_id', fx.studentA1.id);
    }
    await fx?.cleanup();
  });

  it("the student's teacher reads the note, trimmed; the student does not", async () => {
    await writeNote(fx.studentA1.id, '  Wants to play Wonderwall by summer  ');

    await actAs(fx.teacherA);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBe(
      'Wants to play Wonderwall by summer'
    );

    await actAs(fx.studentA1);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBeNull();
  });

  it('a blank note or no note reads as none', async () => {
    await writeNote(fx.studentA1.id, '   ');
    await actAs(fx.teacherA);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBeNull();
    await expect(getStudentPrivateNote(fx.studentB1.id)).resolves.toBeNull();
  });
});
