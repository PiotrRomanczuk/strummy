/**
 * `getRecentAudit` against the real dev database (#2902): the actor's role
 * comes from their profile (admin / teacher / student / system), each row
 * carries a translation key with its values, and RLS keeps a non-admin to the
 * rows they acted in.
 *
 * The four seeded rows are dated a day ahead so they lead the newest-first
 * list however busy the shared stack is; they are deleted by id afterwards.
 */
import { getRecentAudit, type AuditEntry } from './admin-audit-queries';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../testing/rls';

describeIfRls('getRecentAudit (real database)', () => {
  let fx: TwoTeacherFixture;
  let admin: Omit<SeededUser, 'client'>;
  const token = `audit-${Date.now()}`;
  const ids: Record<'admin' | 'teacher' | 'student' | 'system', string> = {
    admin: '',
    teacher: '',
    student: '',
    system: '',
  };

  const seedAudit = async (actorId: string | null, offsetMs: number, row: object) => {
    const { data, error } = await fx.service
      .from('audit_log')
      .insert({
        actor_id: actorId,
        created_at: new Date(Date.now() + 86_400_000 + offsetMs).toISOString(),
        ...row,
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed audit_log failed: ${error?.message ?? 'no row'}`);
    return data.id as string;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', token);
    ids.admin = await seedAudit(admin.id, 4, {
      entity_type: 'profile',
      entity_id: fx.teacherB.id,
      action: 'role_changed',
      changes: { old: { is_teacher: false }, new: { is_teacher: true, full_name: `T ${token}` } },
    });
    ids.teacher = await seedAudit(fx.teacherA.id, 3, {
      entity_type: 'lesson',
      entity_id: fx.lessonA.id,
      action: 'created',
      changes: { id: fx.lessonA.id, title: `Lesson ${token}` },
    });
    ids.student = await seedAudit(fx.studentA1.id, 2, {
      entity_type: 'assignment',
      entity_id: fx.lessonA.id,
      action: 'status_changed',
      changes: { old: { status: 'in_progress' }, new: { status: 'completed' } },
    });
    ids.system = await seedAudit(null, 1, {
      entity_type: 'lesson',
      entity_id: fx.lessonA.id,
      action: 'cancelled',
      changes: { old: { status: 'SCHEDULED' }, new: { status: 'CANCELLED' } },
    });
  }, 60_000);

  afterAll(async () => {
    const seeded = Object.values(ids).filter(Boolean);
    if (seeded.length > 0) {
      const { error } = await fx.service.from('audit_log').delete().in('id', seeded);
      if (error) throw new Error(`audit_log cleanup failed: ${error.message}`);
    }
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  const mine = (entries: AuditEntry[]) =>
    Object.fromEntries(
      entries
        .filter((e) => Object.values(ids).includes(e.id))
        .map((e) => [Object.keys(ids).find((k) => ids[k as keyof typeof ids] === e.id), e])
    ) as Partial<Record<keyof typeof ids, AuditEntry>>;

  it('gives an admin every row, with the actor role from the profile and an event key', async () => {
    await actAs(admin);
    const rows = mine(await getRecentAudit(60));

    expect(rows.admin).toMatchObject({
      actorRole: 'admin',
      eventKey: 'profile.role_changed',
      params: { target: `T ${token}`, roleChanges: [{ role: 'teacher', isGranted: true }] },
      role: 'admin',
    });
    expect(rows.teacher).toMatchObject({
      actorRole: 'teacher',
      eventKey: 'lesson.created',
      params: { target: `Lesson ${token}` },
      object: `lesson “Lesson ${token}”`,
    });
    // The legacy label called a student "teacher"; actorRole does not.
    expect(rows.student).toMatchObject({
      actorRole: 'student',
      eventKey: 'assignment.status_changed',
      params: { target: null, fromStatus: 'in_progress', toStatus: 'completed' },
      role: 'teacher',
    });
    expect(rows.system).toMatchObject({
      actorRole: 'system',
      actorName: null,
      eventKey: 'lesson.cancelled',
      params: { fromStatus: 'SCHEDULED', toStatus: 'CANCELLED' },
      who: 'system',
    });
  });

  // A non-admin reaches only `audit_log_select_own`. On the shared dev stack
  // (over a million rows) that scan can hit the statement timeout, and the
  // query then returns []; either way no one else's row may come back.
  it.each([
    ['teacher', () => fx.teacherA, 'teacher'],
    ['student', () => fx.studentA1, 'student'],
  ] as const)('gives a %s none of the other roles’ rows', async (_label, who, own) => {
    await actAs(who());
    const entries = await getRecentAudit(60);
    expect(Object.keys(mine(entries)).filter((k) => k !== own)).toEqual([]);
    expect(entries.every((e) => e.actorRole === own)).toBe(true);
  });

  it('gives an anonymous caller nothing', async () => {
    actAsAnonymous();
    expect(await getRecentAudit(60)).toEqual([]);
  });
});
