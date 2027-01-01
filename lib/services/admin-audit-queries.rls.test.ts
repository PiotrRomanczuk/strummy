/**
 * `getRecentAudit` against the real dev database (#2902): the actor's role
 * comes from their profile (admin / teacher / student / system), each row
 * carries a translation key with its values, and RLS keeps a non-admin to the
 * rows they acted in.
 *
 * The four seeded rows are dated a day ahead so they lead the newest-first
 * list however busy the shared stack is; they are deleted by id afterwards.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { PUT } from '@/app/api/users/[id]/route';

import { getRecentAudit, type AuditEntry } from './admin-audit-queries';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '../testing/rls';
import { apiRequest } from '../testing/rls/api-request';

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

  /** Rows of the long run of sign-ins. */
  const signIns: string[] = [];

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
    const seeded = [...Object.values(ids), ...signIns].filter(Boolean);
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

  describe('what an admin did, as the trigger records it', () => {
    /** The newest entry of this kind about one person. */
    const newest = async (eventKey: string, target: string) =>
      (await getRecentAudit(60)).find((e) => e.eventKey === eventKey && e.params.target === target);
    const edit = async (id: string, body: Record<string, unknown>) => {
      const request = apiRequest(`/api/users/${id}`, { method: 'PUT', body });
      const response = await PUT(request, { params: Promise.resolve({ id }) });
      expect(response.status).toBe(200);
    };
    let person: Omit<SeededUser, 'client'>;
    const name = `Person ${token}`;

    beforeAll(async () => {
      person = await createRlsUser(fx.service, 'student', `${token}-person`, {
        is_development: false,
        is_parent: true,
        full_name: name,
      });
      await updateRow(fx.service, 'profiles', admin.id, { is_development: false });
      await actAs(admin);
    });
    afterAll(async () => {
      if (person) await fx.service.auth.admin.deleteUser(person.userId);
    });

    it('names the person whose role changed, although the row holds only the role', async () => {
      await edit(person.id, { isTeacher: true });
      expect(await newest('profile.role_changed', name)).toMatchObject({
        actorRole: 'admin',
        params: { target: name, roleChanges: [{ role: 'teacher', isGranted: true }] },
        object: `profile “${name}”`,
      });
    });

    it('shows a field that was emptied', async () => {
      const child = await createRlsUser(fx.service, 'student', `${token}-child`, {
        is_development: false,
        parent_id: person.id,
        full_name: `Child ${token}`,
      });
      await edit(child.id, { parentId: null });
      const entry = await newest('profile.updated', `Child ${token}`);
      await fx.service.auth.admin.deleteUser(child.userId);
      expect(entry).toMatchObject({ actorRole: 'admin' });
    });

    it('still finds it behind a long run of sign-ins', async () => {
      const signInRow = (_: unknown, i: number) => ({
        entity_type: 'profile',
        entity_id: person.id,
        actor_id: null,
        action: 'updated',
        // Newer than anything else: two days ahead, a second apart.
        created_at: new Date(Date.now() + 2 * 86_400_000 + i * 1000).toISOString(),
        changes: {
          old: { failed_login_attempts: i % 5, updated_at: `${i}` },
          new: { failed_login_attempts: 0, updated_at: `${i + 1}` },
        },
      });
      const { data, error } = await fx.service
        .from('audit_log')
        .insert(Array.from({ length: 130 }, signInRow))
        .select('id');
      signIns.push(...(data ?? []).map((row) => row.id as string));
      expect(error).toBeNull();
      const [first] = await getRecentAudit(1);
      expect(Object.values(ids)).toContain(first?.id);
    });
  });

  it('gives an anonymous caller nothing', async () => {
    actAsAnonymous();
    expect(await getRecentAudit(60)).toEqual([]);
  });
});
