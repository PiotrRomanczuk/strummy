/**
 * "Students to invite" card on the real dev database (#1264, #1201).
 *
 * A teacher's card lists shadow students from past lessons. A student added by
 * the Google Calendar import (address in `invite_email`) or by the lesson form
 * before 2026-12-03 (address only in `email`) must appear; a placeholder
 * address, a cancelled lesson, a claimed account and another teacher's student
 * must not. The query runs as the signed-in teacher, so RLS decides what is
 * visible at all.
 */

import '@/tests/helpers/no-log-persist';
import { actAs, createRlsUser, createServiceClient, describeIfRls } from '../index';
import { readRlsEnv } from '../env';
import { createShadowStudent } from '@/lib/services/import-utils';

const past = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

describeIfRls('students to invite — real database', () => {
  const service = createServiceClient();
  const token = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const mail = (name: string) => `invite-${name}-${token}@guitarcrm.local`;
  const profileIds: string[] = [];
  const authIds: string[] = [];
  const lessonIds: string[] = [];

  type Seeded = Awaited<ReturnType<typeof createRlsUser>>;
  let teacher: Seeded;
  let otherTeacher: Seeded;
  let getStudentsToInvite: (
    id: string,
    now: Date
  ) => Promise<{ studentId: string; email: string }[]>;

  async function shadow(name: string, fields: Record<string, unknown>) {
    const { data, error } = await service
      .from('profiles')
      .insert({ full_name: `RLS ${name} ${token}`, is_student: true, is_shadow: true, ...fields })
      .select('id')
      .single();
    if (error || !data) throw new Error(`shadow ${name}: ${error?.message}`);
    profileIds.push(data.id);
    return data.id as string;
  }

  async function lessonFor(teacherId: string, studentId: string, extra = {}) {
    const { data, error } = await service
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        scheduled_at: past(2),
        duration_minutes: 60,
        status: 'COMPLETED',
        ...extra,
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`lesson: ${error?.message}`);
    lessonIds.push(data.id);
  }

  beforeAll(async () => {
    teacher = await createRlsUser(service, 'teacher', `inv-t-${token}`, { is_development: false });
    otherTeacher = await createRlsUser(service, 'teacher', `inv-o-${token}`, {
      is_development: false,
    });
    authIds.push(teacher.userId, otherTeacher.userId);
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    await actAs(teacher); // points the app at the dev stack, signs the teacher in
    ({ getStudentsToInvite } = await import('@/lib/services/teacher-invite-queries'));
  }, 60_000);

  afterAll(async () => {
    if (lessonIds.length) await service.from('lessons').delete().in('id', lessonIds);
    if (profileIds.length) await service.from('profiles').delete().in('id', profileIds);
    for (const id of authIds) await service.auth.admin.deleteUser(id);
  }, 60_000);

  it('lists the shadow students the calendar and the lesson form made, each at their real address', async () => {
    // The calendar import writes invite_email; the old lesson form only email.
    const created = await createShadowStudent(mail('calendar'), 'Cal', 'Guest', service);
    if (!created.profileId) throw new Error(created.error);
    profileIds.push(created.profileId);
    const legacy = await shadow('legacy', { email: mail('legacy'), invite_email: null });
    const placeholder = await shadow('placeholder', {
      email: `shadow_${crypto.randomUUID()}@placeholder.com`,
      invite_email: null,
    });
    const cancelled = await shadow('cancelled', { invite_email: mail('cancelled') });
    // A claimed student has a sign-in account and is no longer a shadow.
    const claimedUser = await createRlsUser(service, 'student', `inv-c-${token}`, {
      invite_email: mail('claimed'),
    });
    authIds.push(claimedUser.userId);
    const claimed = claimedUser.id;
    const foreign = await shadow('foreign', { invite_email: mail('foreign') });

    await lessonFor(teacher.id, created.profileId);
    await lessonFor(teacher.id, legacy);
    await lessonFor(teacher.id, placeholder);
    await lessonFor(teacher.id, cancelled, { status: 'CANCELLED' });
    await lessonFor(teacher.id, claimed);
    await lessonFor(otherTeacher.id, foreign);
    await lessonFor(teacher.id, created.profileId, {
      scheduled_at: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'SCHEDULED',
    });

    await actAs(teacher);
    const listed = await getStudentsToInvite(teacher.id, new Date());
    const mine = listed.filter((s) => profileIds.includes(s.studentId));

    expect(mine.map((s) => s.studentId).sort()).toEqual([created.profileId, legacy].sort());
    expect(mine.find((s) => s.studentId === legacy)?.email).toBe(mail('legacy'));
    expect(mine.find((s) => s.studentId === created.profileId)?.email).toBe(mail('calendar'));
  });

  it('shows another teacher nothing of this teacher’s students', async () => {
    await actAs(otherTeacher);
    const listed = await getStudentsToInvite(otherTeacher.id, new Date());
    const foreignToThem = listed.filter((s) => s.email.endsWith(`${token}@guitarcrm.local`));
    // Only their own shadow student can appear — never the first teacher's.
    expect(foreignToThem.map((s) => s.email)).toEqual([mail('foreign')]);
  });
});
