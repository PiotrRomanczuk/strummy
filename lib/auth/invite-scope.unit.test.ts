/**
 * Decision table of `mayInviteProfile`. The relation (`canActOnStudent`,
 * `getTeacherStudentIds`) is the database's answer and is faked here; the
 * parent lookup is a fake admin client that records its filters.
 */
import { canActOnStudent, getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { mayInviteProfile } from './invite-scope';

jest.mock('@/lib/access/teacher-student-check', () => ({
  canActOnStudent: jest.fn(),
  getTeacherStudentIds: jest.fn(),
}));

const relation = canActOnStudent as jest.Mock;
const ownStudents = getTeacherStudentIds as jest.Mock;
const client = {} as Parameters<typeof mayInviteProfile>[0];
const teacher = { profileId: 'teacher-1', isAdmin: false };

function adminReturning(rows: unknown[] | null, error: unknown = null) {
  const calls: unknown[][] = [];
  const query = {
    select: (...a: unknown[]) => (calls.push(['select', ...a]), query),
    in: (...a: unknown[]) => (calls.push(['in', ...a]), query),
    eq: (...a: unknown[]) => (calls.push(['eq', ...a]), query),
    limit: () => Promise.resolve({ data: rows, error }),
  };
  const admin = { from: () => query } as unknown as Parameters<typeof mayInviteProfile>[1];
  return { admin, calls };
}

beforeEach(() => {
  jest.clearAllMocks();
  relation.mockResolvedValue(false);
  ownStudents.mockResolvedValue([]);
});

it('allows an admin without asking anything', async () => {
  const { admin, calls } = adminReturning([]);
  await expect(
    mayInviteProfile(client, admin, { profileId: 'a', isAdmin: true }, 'x')
  ).resolves.toBe(true);
  expect(relation).not.toHaveBeenCalled();
  expect(calls).toHaveLength(0);
});

it('refuses a caller without a profile id', async () => {
  const { admin } = adminReturning([]);
  await expect(
    mayInviteProfile(client, admin, { profileId: null, isAdmin: false }, 'x')
  ).resolves.toBe(false);
});

it('allows a student the teacher teaches', async () => {
  relation.mockResolvedValue(true);
  const { admin, calls } = adminReturning([]);
  await expect(mayInviteProfile(client, admin, teacher, 'student-1')).resolves.toBe(true);
  expect(relation).toHaveBeenCalledWith(client, teacher, 'student-1');
  expect(calls).toHaveLength(0);
});

it('refuses a profile the teacher has no student for, without an admin read', async () => {
  const { admin, calls } = adminReturning([{ id: 'someone' }]);
  await expect(mayInviteProfile(client, admin, teacher, 'other')).resolves.toBe(false);
  expect(calls).toHaveLength(0);
});

it('allows the parent of an own student, looking only among own students', async () => {
  ownStudents.mockResolvedValue(['student-1', 'student-2']);
  const { admin, calls } = adminReturning([{ id: 'student-2' }]);
  await expect(mayInviteProfile(client, admin, teacher, 'parent-1')).resolves.toBe(true);
  expect(calls).toContainEqual(['in', 'id', ['student-1', 'student-2']]);
  expect(calls).toContainEqual(['eq', 'parent_id', 'parent-1']);
});

it.each([
  ['no own student has this parent', [], null],
  ['the lookup errors', null, { message: 'boom' }],
])('refuses when %s', async (_case, rows, error) => {
  ownStudents.mockResolvedValue(['student-1']);
  const { admin } = adminReturning(rows, error);
  await expect(mayInviteProfile(client, admin, teacher, 'parent-x')).resolves.toBe(false);
});
