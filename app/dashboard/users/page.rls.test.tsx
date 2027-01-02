/**
 * What `/dashboard/users` does with its address: the four filters it reads and
 * the rows it then lists, as an admin on the real database. Every search is the
 * e-mail of one of two fixture students, so no other profile can answer it.
 *
 * @see app/dashboard/users/page.tsx
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { ComponentProps, ReactElement } from 'react';

import type { UsersList } from '@/components/users/users-list/UsersList';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import UsersListPage from './page';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});

type Address = Record<string, string | string[]>;
type ListProps = ComponentProps<typeof UsersList>;

/** What the page hands to the list. */
async function listFor(address: Address): Promise<ListProps> {
  const page = (await UsersListPage({
    searchParams: Promise.resolve(address),
  })) as ReactElement<{ children: ReactElement<ListProps> }>;
  return page.props.children.props;
}

describeIfRls('users list page — the filters in its address', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    admin = await createRlsUser(fx.service, 'admin', `users-page-${tag}`);
    // A1: an active, archived student. B1: the same, deactivated.
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { student_status: 'archived' });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, {
      student_status: 'archived',
      is_active: false,
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failed.push(`account ${admin.userId}: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  beforeEach(async () => {
    await actAs(admin);
  });

  const ids = (list: ListProps) => list.rows.map((row) => row.id);

  it('reads search, role, studentStatus and active, the first value of a repeated one', async () => {
    const list = await listFor({
      search: [fx.studentB1.email, fx.studentA1.email],
      role: ['student', 'teacher'],
      studentStatus: ['archived', 'active'],
      active: ['false', 'true'],
    });

    expect(list.filters).toEqual({
      search: fx.studentB1.email,
      role: 'student',
      studentStatus: 'archived',
      active: 'false',
    });
    expect(ids(list)).toEqual([fx.studentB1.id]);
    expect(list.isAdmin).toBe(true);
  });

  it.each<[string, Address]>([
    ['a role the student does not have', { role: 'teacher' }],
    ['a status the student does not have', { studentStatus: 'active' }],
    ['active=false for an active student', { active: 'false' }],
  ])('filters the rows by %s', async (_case, filter) => {
    const search = fx.studentA1.email;

    expect(ids(await listFor({ search }))).toEqual([fx.studentA1.id]);
    expect(ids(await listFor({ search, ...filter }))).toEqual([]);
  });

  it('lists a deactivated person only when the address asks for them', async () => {
    const search = fx.studentB1.email;

    expect(ids(await listFor({ search }))).toEqual([]);
    expect(ids(await listFor({ search, active: 'false' }))).toEqual([fx.studentB1.id]);
  });
});
