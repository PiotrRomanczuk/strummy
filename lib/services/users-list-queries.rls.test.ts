/**
 * The users list on the real dev stack, under real sessions (`actAs`):
 * role isolation, the new `skillLevel` / `nextLessonAt` fields, `total` and
 * paging, the `parent` filter, the status tabs, and a constant number of requests per page
 * (OpenProject #2827).
 *
 * Student A1 is shared: teacher A teaches them on day +3, teacher B on day +1.
 * Teacher A must see day +3 (never B's earlier lesson); an admin sees day +1.
 * Every row here belongs to a fixture account, so deleting the accounts
 * (`cleanup()` + the admin) removes the lessons and links with them.
 *
 * @see lib/services/users-list-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { queryFiltersFor } from '@/components/users/users-list/users-list.helpers';
import { getUsersPage, type UserListScope } from './users-list-queries';

type Login = { email: string; password: string; id: string; userId: string };

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

describeIfRls('users list — scope, next lesson, paging, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  const dayOneB = inDays(1);
  const dayThreeA = inDays(3);

  const teacherScope = (id: string): UserListScope => ({
    profileId: id,
    isAdmin: false,
    isTeacher: true,
    isStudent: false,
  });
  const adminScope = (): UserListScope => ({
    profileId: admin.id,
    isAdmin: true,
    isTeacher: false,
    isStudent: false,
  });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    admin = await createRlsUser(fx.service, 'admin', `users-list-${tag}`);
    const lesson = (teacher_id: string, student_id: string, scheduled_at: string) => ({
      teacher_id,
      student_id,
      scheduled_at,
      title: 'RLS users-list lesson',
    });
    const { error } = await fx.service
      .from('lessons')
      .insert([
        lesson(fx.teacherA.id, fx.studentA1.id, dayThreeA),
        lesson(fx.teacherB.id, fx.studentA1.id, dayOneB),
      ]);
    if (error) throw new Error(`seed lessons: ${error.message}`);
    const levels = await fx.service
      .from('profiles')
      .update({ skill_level: 'intermediate' })
      .eq('id', fx.studentA1.id);
    if (levels.error) throw new Error(`seed skill level: ${levels.error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('a teacher sees only their students, with their own next lesson only', async () => {
    await actAs(fx.teacherA);
    const result = await getUsersPage(teacherScope(fx.teacherA.id));

    expect(result.users.map((u) => u.id)).toEqual([fx.studentA1.id]);
    expect(result.total).toBe(1);
    expect(result.users[0].skillLevel).toBe('intermediate');
    expect(new Date(result.users[0].nextLessonAt ?? 0).toISOString()).toBe(dayThreeA);
  });

  it('the other teacher sees the shared student with their own (earlier) lesson', async () => {
    await actAs(fx.teacherB);
    const result = await getUsersPage(teacherScope(fx.teacherB.id));
    const ids = result.users.map((u) => u.id).sort();

    expect(ids).toEqual([fx.studentA1.id, fx.studentB1.id].sort());
    const shared = result.users.find((u) => u.id === fx.studentA1.id);
    expect(new Date(shared?.nextLessonAt ?? 0).toISOString()).toBe(dayOneB);
    expect(result.users.find((u) => u.id === fx.studentB1.id)?.nextLessonAt).toBeNull();
  });

  it('an admin sees the nearest lesson with any teacher', async () => {
    await actAs(admin);
    const result = await getUsersPage(adminScope(), { search: fx.studentA1.email });

    expect(result.users.map((u) => u.id)).toEqual([fx.studentA1.id]);
    expect(new Date(result.users[0].nextLessonAt ?? 0).toISOString()).toBe(dayOneB);
  });

  it('pages report the full total and stay disjoint', async () => {
    await actAs(admin);
    const first = await getUsersPage(adminScope(), {}, 1, 2);
    const second = await getUsersPage(adminScope(), {}, 2, 2);

    expect(first.total).toBeGreaterThanOrEqual(5);
    expect(second.total).toBe(first.total);
    expect(first.users).toHaveLength(2);
    const firstIds = new Set(first.users.map((u) => u.id));
    expect(second.users.some((u) => firstIds.has(u.id))).toBe(false);
  });

  it('role=parent lists only parents', async () => {
    const flag = await fx.service
      .from('profiles')
      .update({ is_parent: true })
      .eq('id', fx.studentB1.id);
    expect(flag.error).toBeNull();
    await actAs(admin);

    const parent = await getUsersPage(adminScope(), {
      role: 'parent',
      search: fx.studentB1.email,
    });
    const notParent = await getUsersPage(adminScope(), {
      role: 'parent',
      search: fx.studentA1.email,
    });

    expect(parent.users.map((u) => u.id)).toEqual([fx.studentB1.id]);
    expect(notParent.users).toEqual([]);
  });

  it('status tabs: the archived tab lists archived students only', async () => {
    // `student_status` defaults to 'archived' for every new profile, the
    // teacher's included; only a student's value means anything.
    const set = await fx.service
      .from('profiles')
      .update({ student_status: 'archived' })
      .in('id', [fx.studentB1.id, fx.teacherA.id]);
    expect(set.error).toBeNull();
    await actAs(admin);
    const ids = async (url: { studentStatus?: string }, search: string) =>
      (await getUsersPage(adminScope(), queryFiltersFor({ ...url, search }))).users.map(
        (u) => u.id
      );

    // The default tab hides nobody by status: new students (archived by default) stay visible.
    expect(await ids({}, fx.teacherA.email)).toEqual([fx.teacherA.id]);
    expect(await ids({}, fx.studentB1.email)).toEqual([fx.studentB1.id]);
    expect(await ids({ studentStatus: 'archived' }, fx.studentB1.email)).toEqual([fx.studentB1.id]);
    expect(await ids({ studentStatus: 'archived' }, fx.teacherA.email)).toEqual([]);
  });

  it('makes the same number of requests for one student and for several', async () => {
    await actAs(admin);
    const spy = jest.spyOn(globalThis, 'fetch');
    const restCalls = () =>
      spy.mock.calls.filter(([url]) => String(url).includes('/rest/v1/')).length;
    try {
      await getUsersPage(adminScope(), { search: fx.studentA1.email });
      const forOne = restCalls();
      spy.mockClear();
      await getUsersPage(adminScope(), {}, 1, 50);
      expect(restCalls()).toBe(forOne);
    } finally {
      spy.mockRestore();
    }
  });
});
