/**
 * Archiving a student (`profiles.student_status`): who may change it, through
 * which path. The teacher path is the `teacher_update_student` RPC (what the
 * archive button calls); a student has no way to change their own status.
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('student_status RLS — archiving a student', () => {
  let fx: TwoTeacherFixture;

  const status = async (id: string) =>
    (await fx.service.from('profiles').select('student_status').eq('id', id).single()).data
      ?.student_status;

  const setStatus = (client: TwoTeacherFixture['teacherA']['client'], id: string, value: string) =>
    client.rpc('teacher_update_student', {
      p_student_id: id,
      p_changes: { student_status: value },
    });

  /** The link is explicit, not assumed from the fixture's lesson. */
  const ensureActiveLink = async (teacherId: string, studentId: string) => {
    const { data } = await fx.service
      .from('teacher_student_links')
      .select('id')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null)
      .limit(1);
    if (data?.length) return;
    const { error } = await fx.service
      .from('teacher_student_links')
      .insert({ teacher_id: teacherId, student_id: studentId, source: 'manual' });
    if (error) throw new Error(`link seed failed: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await ensureActiveLink(fx.teacherA.id, fx.studentA1.id);
    await ensureActiveLink(fx.teacherB.id, fx.studentB1.id);
    // A fixture account does not start active: state the starting point.
    await fx.service
      .from('profiles')
      .update({ student_status: 'active' })
      .in('id', [fx.studentA1.id, fx.studentB1.id]);
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('a student cannot change their own status', async () => {
    const direct = await fx.studentA1.client
      .from('profiles')
      .update({ student_status: 'archived' })
      .eq('id', fx.studentA1.id);
    const viaRpc = await setStatus(fx.studentA1.client, fx.studentA1.id, 'archived');
    // Refused by the self-update guard, or silently matching nothing: either way unchanged.
    expect(direct.error?.code ?? '42501').toBe('42501');
    expect(viaRpc.error).not.toBeNull();
    expect(await status(fx.studentA1.id)).toBe('active');
  });

  it('teacher A archives and restores their own student through the RPC', async () => {
    expect((await setStatus(fx.teacherA.client, fx.studentA1.id, 'archived')).error).toBeNull();
    expect(await status(fx.studentA1.id)).toBe('archived');
    expect((await setStatus(fx.teacherA.client, fx.studentA1.id, 'active')).error).toBeNull();
    expect(await status(fx.studentA1.id)).toBe('active');
  });

  it('archiving an already archived student is a no-op without an error', async () => {
    await setStatus(fx.teacherA.client, fx.studentA1.id, 'archived');
    const again = await setStatus(fx.teacherA.client, fx.studentA1.id, 'archived');
    expect(again.error).toBeNull();
    expect(await status(fx.studentA1.id)).toBe('archived');
    await setStatus(fx.teacherA.client, fx.studentA1.id, 'active');
  });

  it("teacher B is refused on teacher A's student, archive and restore alike", async () => {
    const archive = await setStatus(fx.teacherB.client, fx.studentA1.id, 'archived');
    expect(archive.error?.code).toBe('42501');
    expect(await status(fx.studentA1.id)).toBe('active');

    await setStatus(fx.teacherA.client, fx.studentA1.id, 'archived');
    const restore = await setStatus(fx.teacherB.client, fx.studentA1.id, 'active');
    expect(restore.error?.code).toBe('42501');
    expect(await status(fx.studentA1.id)).toBe('archived');
  });

  it('teacher B cannot write the column directly either', async () => {
    await fx.teacherB.client
      .from('profiles')
      .update({ student_status: 'active' })
      .eq('id', fx.studentA1.id);
    expect(await status(fx.studentA1.id)).toBe('archived');
  });

  it('a teacher whose collaboration has ended is refused', async () => {
    await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id)
      .is('ended_at', null);
    const result = await setStatus(fx.teacherA.client, fx.studentA1.id, 'active');
    expect(result.error?.code).toBe('42501');
    expect(await status(fx.studentA1.id)).toBe('archived');
  });
});
