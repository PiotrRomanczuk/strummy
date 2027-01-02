/**
 * `mayInviteProfile` without the database: the admin, a caller without a
 * profile, and a failed lookup. Whose student or parent it is, on the real
 * database: `app/dashboard/shadow-and-invite.rls.test.ts`.
 */
import { canActOnStudent, getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { mayInviteProfile } from './invite-scope';

jest.mock('@/lib/access/teacher-student-check', () => ({
  canActOnStudent: jest.fn(),
  getTeacherStudentIds: jest.fn(),
}));

type Client = Parameters<typeof mayInviteProfile>[0];
const client = {} as Client;
const from = jest.fn();
const admin = { from } as unknown as Client;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(canActOnStudent).mockResolvedValue(false);
  jest.mocked(getTeacherStudentIds).mockResolvedValue(['student-1']);
});

it('allows an admin without asking anything', async () => {
  const actor = { profileId: 'a', isAdmin: true };
  await expect(mayInviteProfile(client, admin, actor, 'x')).resolves.toBe(true);
  expect(canActOnStudent).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

it('refuses a caller without a profile id, without asking anything', async () => {
  const actor = { profileId: null, isAdmin: false };
  await expect(mayInviteProfile(client, admin, actor, 'x')).resolves.toBe(false);
  expect(canActOnStudent).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

it.each([
  ['allows a parent the lookup finds', null, true],
  ['refuses when the lookup errors, whatever rows came with it', { message: 'boom' }, false],
])('%s', async (_case, error, allowed) => {
  const answer = { data: [{ id: 'student-1' }], error };
  from.mockReturnValue({
    select: () => ({ in: () => ({ eq: () => ({ limit: async () => answer }) }) }),
  });
  const actor = { profileId: 'teacher-1', isAdmin: false };
  await expect(mayInviteProfile(client, admin, actor, 'parent-x')).resolves.toBe(allowed);
});
