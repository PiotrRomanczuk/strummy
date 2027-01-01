/**
 * What the users list makes of the answers of the database: defaults for empty
 * columns, the masked address, the signed-in flag, and what is left when one of
 * the reads fails. Whose rows come back, the filters, the order and the pages
 * are proved on the real one: `users-list-queries*.rls.test.ts`.
 */
import { getUsersList, getUsersPage, type UserListScope } from './users-list-queries';
import { logger } from '@/lib/logger';

const mockOwnRow = jest.fn();
const mockList = jest.fn();
const mockLinks = jest.fn();
const mockLessons = jest.fn();
const mockRange = jest.fn();
const mockFilter = jest.fn();
const mockRpc = jest.fn();

jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
  createLogger: () => ({ warn: jest.fn(), error: jest.fn(), info: jest.fn() }),
}));

/** Filters return the query itself; the last call of each read answers. */
function mockFrom(table: string) {
  if (table === 'teacher_students') return { select: () => ({ eq: () => mockLinks() }) };
  const query: Record<string, unknown> = {
    limit: () => mockLessons(),
    single: () => mockOwnRow(),
    range: (...args: unknown[]) => (mockRange(...args), mockList()),
  };
  for (const filter of ['select', 'eq', 'in', 'or', 'is', 'gte', 'order']) {
    query[filter] = (...args: unknown[]) => (mockFilter(table, filter, ...args), query);
  }
  return query;
}
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({ from: mockFrom, rpc: mockRpc })),
}));

const NO_ROLES = { profileId: 'viewer', isAdmin: false, isTeacher: false, isStudent: false };
const studentScope: UserListScope = { ...NO_ROLES, isStudent: true };
const teacherScope: UserListScope = { ...NO_ROLES, isTeacher: true };
const adminScope: UserListScope = { ...NO_ROLES, isAdmin: true };

const fullRow = {
  id: 'u-1',
  email: 'user@example.com',
  full_name: 'User One',
  is_admin: true,
  is_teacher: true,
  is_student: false,
  is_shadow: false,
  is_active: false,
  invite_email: 'invite@example.com',
  student_status: 'archived',
  created_at: '2026-01-01T00:00:00Z',
};
const nullRow = {
  ...Object.fromEntries(Object.keys(fullRow).map((column) => [column, null])),
  id: 'u-2',
};
const listed = (...rows: unknown[]) =>
  mockList.mockResolvedValue({ data: rows, error: null, count: rows.length });

beforeEach(() => {
  jest.clearAllMocks();
  const nothing = { data: [], error: null };
  mockOwnRow.mockResolvedValue({ data: null, error: null });
  for (const read of [mockList, mockLinks, mockLessons, mockRpc]) read.mockResolvedValue(nothing);
});

describe('a row of the list', () => {
  it('carries every column; a student reading their own row has signed in', async () => {
    mockOwnRow.mockResolvedValue({ data: fullRow, error: null });
    await expect(getUsersList(studentScope)).resolves.toEqual([
      {
        id: 'u-1',
        fullName: 'User One',
        email: 'user@example.com',
        isAdmin: true,
        isTeacher: true,
        isStudent: false,
        isShadow: false,
        isActive: false,
        inviteEmail: 'invite@example.com',
        studentStatus: 'archived',
        createdAt: '2026-01-01T00:00:00Z',
        hasSignedIn: true,
        skillLevel: null,
        nextLessonAt: null,
      },
    ]);
  });

  it('has defaults for empty columns', async () => {
    listed(nullRow);
    await expect(getUsersList(adminScope)).resolves.toEqual([
      {
        id: 'u-2',
        fullName: null,
        email: '',
        isAdmin: false,
        isTeacher: false,
        isStudent: false,
        isShadow: false,
        isActive: true,
        inviteEmail: null,
        studentStatus: 'active',
        createdAt: null,
        hasSignedIn: false,
        skillLevel: null,
        nextLessonAt: null,
      },
    ]);
  });

  it('masks a placeholder address', async () => {
    listed({ ...fullRow, email: 'shadow_abc-123@placeholder.com' });
    expect((await getUsersList(adminScope))[0].email).toBeNull();
  });

  it('has the level and the earliest next lesson of that student', async () => {
    listed({ ...fullRow, skill_level: 'beginner' }, nullRow);
    const lesson = (day: number) => ({
      student_id: 'u-1',
      scheduled_at: `2026-12-${day}T10:00:00Z`,
    });
    mockLessons.mockResolvedValue({ data: [lesson(10), lesson(17)], error: null });

    const { users } = await getUsersPage(adminScope);

    expect(users[0]).toMatchObject({
      skillLevel: 'beginner',
      nextLessonAt: '2026-12-10T10:00:00Z',
    });
    expect(users[1]).toMatchObject({ skillLevel: null, nextLessonAt: null });
  });
});

describe('hasSignedIn', () => {
  // An invited person is no shadow any more, yet may never have signed in: the
  // invite button must not disappear for them. A failed lookup says "nobody",
  // which at worst offers a mail too many; the opposite would hide the button.
  it.each([
    ['true for an id the lookup returns', { data: [{ profile_id: 'u-1' }], error: null }, true],
    ['false for an id it leaves out', { data: [{ profile_id: 'u-9' }], error: null }, false],
    ['false when it answers nothing', { data: null, error: null }, false],
    ['false when it fails', { data: null, error: { message: 'denied' } }, false],
  ])('is %s', async (_case, answer, expected) => {
    listed(fullRow);
    mockRpc.mockResolvedValue(answer);

    const [user] = await getUsersList(adminScope);

    expect(user).toMatchObject({ isShadow: false, hasSignedIn: expected });
    expect(mockRpc).toHaveBeenCalledWith('profiles_signed_in', { p_profile_ids: ['u-1'] });
    const warnings = answer.error
      ? [['[users-list-queries] signed-in lookup failed', { error: 'denied' }]]
      : [];
    expect(jest.mocked(logger.warn).mock.calls).toEqual(warnings);
  });
});

describe('when there is nothing to list, or a read fails', () => {
  it.each([
    ['the own row cannot be read', { data: null, error: { message: 'not found' } }],
    ['the own row is missing', { data: null, error: null }],
  ])('a student gets an empty list when %s', async (_case, answer) => {
    mockOwnRow.mockResolvedValue(answer);
    await expect(getUsersPage(studentScope)).resolves.toMatchObject({ users: [], total: 0 });
  });

  it.each([[[]], [null]])('a teacher without students reads no profiles (%j)', async (data) => {
    mockLinks.mockResolvedValue({ data, error: null });
    await expect(getUsersList(teacherScope)).resolves.toEqual([]);
    expect(mockList).not.toHaveBeenCalled();
  });

  it('a failed list is empty, and logged', async () => {
    mockList.mockResolvedValue({ data: null, error: { message: 'boom', code: '500' } });
    await expect(getUsersList(adminScope)).resolves.toEqual([]);
    expect(logger.warn).toHaveBeenCalledWith('[users-list-queries] list error', {
      error: 'boom',
      code: '500',
    });
  });

  it.each([[[]], [null]])('an empty page asks for nothing more (%j)', async (data) => {
    mockList.mockResolvedValue({ data, error: null, count: null });
    await expect(getUsersPage(adminScope)).resolves.toMatchObject({ users: [], total: 0 });
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockLessons).not.toHaveBeenCalled();
  });

  it.each([[{ message: 'denied' }], [null]])(
    'a list without lessons still lists people (error: %j)',
    async (error) => {
      listed(fullRow);
      mockLessons.mockResolvedValue({ data: null, error });

      const { users } = await getUsersPage(adminScope);

      expect(users).toEqual([expect.objectContaining({ id: 'u-1', nextLessonAt: null })]);
      const warnings = error
        ? [['[users-list-queries] next-lesson lookup failed', { error: 'denied' }]]
        : [];
      expect(jest.mocked(logger.warn).mock.calls).toEqual(warnings);
    }
  );
});

it('sends every filter at once, for the own students of a teacher', async () => {
  mockLinks.mockResolvedValue({ data: [{ student_id: 'u-1' }], error: null });

  await getUsersPage(teacherScope, {
    search: 'emma',
    role: 'student',
    studentStatus: 'archived',
    active: 'false',
  });

  const sent = mockFilter.mock.calls.filter(([, name]) => ['in', 'or', 'eq'].includes(name));
  expect(sent).toEqual([
    ['profiles', 'in', 'id', ['u-1']],
    ['profiles', 'or', 'email.imatch."***=emma",full_name.imatch."***=emma"'],
    ['profiles', 'eq', 'is_student', true],
    ['profiles', 'eq', 'student_status', 'archived'],
    ['profiles', 'eq', 'is_active', false],
  ]);
});

describe('the size of a page', () => {
  it('is 50, and never over 200 or before the first page', async () => {
    await expect(getUsersPage(adminScope, {}, 2)).resolves.toMatchObject({ page: 2, pageSize: 50 });
    expect(mockRange).toHaveBeenLastCalledWith(50, 99);
    await expect(getUsersPage(adminScope, {}, -3, 5000)).resolves.toMatchObject({
      page: 1,
      pageSize: 200,
    });
    expect(mockRange).toHaveBeenLastCalledWith(0, 199);
  });

  it('is 200 for getUsersList', async () => {
    await getUsersList(adminScope);
    expect(mockRange).toHaveBeenCalledWith(0, 199);
  });
});
