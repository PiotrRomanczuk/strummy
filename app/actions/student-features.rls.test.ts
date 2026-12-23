/**
 * Turning a student's feature on and off — the real server action under real
 * sessions (`actAs`), on the dev stack.
 *
 * The action writes with the caller's client, so `student_feature_access` RLS
 * limits a teacher to the students they teach; the action gate refuses
 * anonymous callers and students before any write. Every row here belongs to
 * a fixture student, so `cleanup()` cascades it away.
 *
 * @see app/actions/student-features.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  updateRow,
  type TwoTeacherFixture,
  seedTwoTeachers,
} from '@/lib/testing/rls';
import { setStudentFeature } from './student-features';

const FEATURE = 'chord-map';

describeIfRls('setStudentFeature — only the student’s own teacher, on the real database', () => {
  let fx: TwoTeacherFixture;

  const features = async (studentId: string) => {
    const { data, error } = await fx.service
      .from('student_feature_access')
      .select('feature_key')
      .eq('student_id', studentId);
    expect(error).toBeNull();
    return (data ?? []).map((row) => row.feature_key);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('an anonymous caller is refused and nothing is written', async () => {
    actAsAnonymous();
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: true })
    ).resolves.toEqual({ error: 'Unauthorized' });
    expect(await features(fx.studentA1.id)).toEqual([]);
  });

  it('a student cannot turn a feature on for themselves', async () => {
    await actAs(fx.studentA1);
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: true })
    ).resolves.toEqual({ error: 'Forbidden' });
    expect(await features(fx.studentA1.id)).toEqual([]);
  });

  it("teacher B cannot turn a feature on for teacher A's student", async () => {
    await actAs(fx.teacherB);
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: true })
    ).resolves.toEqual({ error: 'Forbidden' });
    expect(await features(fx.studentA1.id)).toEqual([]);
  });

  it('teacher A turns it on for their own student — the refusals are not blanket', async () => {
    await actAs(fx.teacherA);
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: true })
    ).resolves.toEqual({});
    expect(await features(fx.studentA1.id)).toEqual([FEATURE]);
  });

  it("teacher B cannot turn it off again: they get an error and teacher A's feature stays", async () => {
    await actAs(fx.teacherB);
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: false })
    ).resolves.toEqual({ error: 'Forbidden' });
    expect(await features(fx.studentA1.id)).toEqual([FEATURE]);
  });

  it('a student cannot turn off a feature the teacher turned on', async () => {
    await actAs(fx.studentA1);
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: false })
    ).resolves.toEqual({ error: 'Forbidden' });
    expect(await features(fx.studentA1.id)).toEqual([FEATURE]);
  });

  it('teacher A is refused once the collaboration has ended, on and off', async () => {
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id)
      .is('ended_at', null);
    expect(error).toBeNull();

    await actAs(fx.teacherA);
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: 'song-harmony', isEnabled: true })
    ).resolves.toEqual({ error: 'Forbidden' });
    await expect(
      setStudentFeature({ studentId: fx.studentA1.id, feature: FEATURE, isEnabled: false })
    ).resolves.toEqual({ error: 'Forbidden' });
    expect(await features(fx.studentA1.id)).toEqual([FEATURE]);
  });
});
