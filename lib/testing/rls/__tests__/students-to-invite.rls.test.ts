/**
 * Who the teacher's "no account yet" card shows first (#1264, #2708), on the
 * real dev database: students who paid and still have no account. Paying for
 * the first lesson invites by itself, so these were not reached. A student who
 * has not paid, one with an account and another teacher's student must not be
 * there. The query runs as the signed-in teacher, so RLS decides what is
 * visible at all.
 */

import '@/tests/helpers/no-log-persist';
import { getStudentsToInvite } from '@/lib/services/teacher-invite-queries';

import {
  actAs,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('students to invite — real database', () => {
  let fx: TwoTeacherFixture;
  const profileIds: string[] = [];
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  /** A student of this teacher without an account. */
  const shadow = async (teacherId: string, name: string) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS ${name} ${token}`,
      invite_email: `rls-to-invite-${name}-${token}@${RLS_EMAIL_DOMAIN}`,
      is_student: true,
      is_shadow: true,
    });
    profileIds.push(id);
    const link = await fx.service
      .from('teacher_students')
      .insert({ teacher_id: teacherId, student_id: id });
    if (link.error) throw new Error(`link: ${link.error.message}`);
    return id;
  };
  const sale = (teacherId: string, studentId: string, status: 'paid' | 'pending' = 'paid') =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: teacherId,
      student_id: studentId,
      payer_id: studentId,
      description: 'RLS to invite',
      lesson_count: 4,
      amount_cents: 48000,
      status,
      ...(status === 'paid'
        ? { paid_at: new Date().toISOString(), payment_method: 'transfer' }
        : {}),
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);
  afterAll(async () => {
    if (!fx) return;
    const teachers = [fx.teacherA.id, fx.teacherB.id];
    await fx.service.from('package_purchases').delete().in('teacher_id', teachers);
    if (profileIds.length) await fx.service.from('profiles').delete().in('id', profileIds);
    await fx.cleanup();
  }, 60_000);

  it("lists who paid and has no account, once, and nobody of another teacher's", async () => {
    const paid = await shadow(fx.teacherA.id, 'paid');
    const waiting = await shadow(fx.teacherA.id, 'waiting');
    const foreign = await shadow(fx.teacherB.id, 'foreign');
    // The account of a child is the parent's, so a child is not invited.
    const child = await shadow(fx.teacherA.id, 'child');
    const parent = await shadow(fx.teacherA.id, 'parent');
    await updateRow(fx.service, 'profiles', parent, { is_parent: true, is_student: false });
    await updateRow(fx.service, 'profiles', child, { parent_id: parent });
    await sale(fx.teacherA.id, child);
    await sale(fx.teacherA.id, paid);
    await sale(fx.teacherA.id, paid);
    await sale(fx.teacherA.id, waiting, 'pending');
    await sale(fx.teacherA.id, fx.studentA1.id);
    await sale(fx.teacherB.id, foreign);

    await actAs(fx.teacherA);
    expect(await getStudentsToInvite(fx.teacherA.id)).toEqual([{ studentId: paid }]);
    expect(await getStudentsToInvite(fx.teacherB.id)).toEqual([]);

    await actAs(fx.teacherB);
    expect(await getStudentsToInvite(fx.teacherB.id)).toEqual([{ studentId: foreign }]);
  });
});
