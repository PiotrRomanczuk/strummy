/**
 * @jest-environment node
 *
 * app/dashboard/actions.ts — bad input. Every action parses its arguments
 * (schemas/DashboardUserActionSchema.ts) right after the action gate and
 * before any database client is made, so a refused value never reaches a query.
 * Only the session is faked: a signed-in admin who is also a teacher.
 */
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import {
  createShadowUser,
  deleteShadowUser,
  deleteUser,
  getAuthEvents,
  inviteShadowUser,
  inviteUser,
  sendUserInvite,
  type AuthEventFilters,
} from './actions';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const VALID_ID = '5f0c8a52-6b1e-4c3a-9d2f-0a1b2c3d4e5f';
const BAD_IDS = ['', 'not-a-uuid', "1' or '1'='1", '5f0c8a52-6b1e-4c3a-9d2f'];

beforeEach(() => {
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'auth-admin' },
    profileId: 'a0000000-1111-4111-8111-000000000001',
    isAdmin: true,
    isTeacher: true,
    isStudent: false,
    isParent: false,
    isDevelopment: false,
  } as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
});

describe.each(BAD_IDS)('a profile id that is not a uuid (%j)', (badId) => {
  it('sendUserInvite: User not found', async () => {
    await expect(sendUserInvite(badId)).rejects.toThrow('User not found');
  });

  it('inviteShadowUser: User not found', async () => {
    await expect(inviteShadowUser(badId, 'ann@example.com')).rejects.toThrow('User not found');
  });

  it('deleteUser: the deactivation fails', async () => {
    await expect(deleteUser(badId)).rejects.toThrow('Failed to deactivate user');
  });

  it('deleteShadowUser: Profile not found', async () => {
    await expect(deleteShadowUser(badId)).rejects.toThrow('Profile not found');
  });
});

describe('an address that is not an e-mail', () => {
  it.each(['', '   ', 'ann', 'ann@', '@example.com'])('is refused: %j', async (bad) => {
    await expect(inviteShadowUser(VALID_ID, bad)).rejects.toThrow('An invite email is required');
    await expect(createShadowUser(bad)).rejects.toThrow('An email address is required');
    await expect(inviteUser(bad, 'Ann', 'teacher')).rejects.toThrow(
      'Failed to invite user: invalid input'
    );
  });

  it('is checked before the caller for inviteShadowUser, as before', async () => {
    jest.mocked(getUserWithRolesSSR).mockClear();
    await expect(inviteShadowUser(VALID_ID, 'ann')).rejects.toThrow('An invite email is required');
    expect(getUserWithRolesSSR).not.toHaveBeenCalled();
  });
});

describe('inviteUser: the other fields', () => {
  it.each([
    ['an unknown role', ['ann@example.com', 'Ann', 'owner']],
    ['a name over 200 characters', ['ann@example.com', 'A'.repeat(201), 'student']],
    ['a phone over 40 characters', ['ann@example.com', 'Ann', 'student', '1'.repeat(41)]],
  ])('refuses %s', async (_case, args) => {
    const [email, name, role, phone] = args as [string, string, 'student', string?];
    await expect(inviteUser(email, name, role, phone)).rejects.toThrow(
      'Failed to invite user: invalid input'
    );
  });
});

describe('getAuthEvents: filters', () => {
  it.each<[string, unknown]>([
    ['a limit over 1000', { limit: 5000 }],
    ['a fractional limit', { limit: 1.5 }],
    ['success that is not a boolean', { success: 'yes' }],
    ['an over-long search', { email: 'x'.repeat(300) }],
  ])('returns an empty list for %s', async (_case, filters) => {
    await expect(getAuthEvents(filters as AuthEventFilters)).resolves.toEqual([]);
  });
});

// #4055. No database client is faked here, so a call that got past the gate
// would fail with another message.
describe('a demo account that holds every role', () => {
  const signInDemo = async () => {
    const caller = await getUserWithRolesSSR();
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({ ...caller, isDevelopment: true });
  };
  const demoWrites = process.env.DEMO_WRITES_ENABLED;
  beforeEach(async () => {
    delete process.env.DEMO_WRITES_ENABLED;
    await signInDemo();
  });
  afterEach(() => {
    if (demoWrites === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = demoWrites;
  });

  it.each<[string, () => Promise<unknown>]>([
    ['sendUserInvite', () => sendUserInvite(VALID_ID)],
    ['inviteShadowUser', () => inviteShadowUser(VALID_ID, 'ann@example.com')],
    ['inviteUser', () => inviteUser('ann@example.com', 'Ann', 'teacher')],
    ['createShadowUser', () => createShadowUser('ann@example.com')],
    ['deleteUser', () => deleteUser(VALID_ID)],
    ['deleteShadowUser', () => deleteShadowUser(VALID_ID)],
  ])('%s is refused', async (_action, call) => {
    await expect(call()).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);
  });

  it('is refused before the arguments are read', async () => {
    await expect(sendUserInvite('not-a-uuid')).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);
    await expect(inviteUser('ann', 'Ann', 'teacher')).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);
  });

  it('passes the gate with DEMO_WRITES_ENABLED=true', async () => {
    process.env.DEMO_WRITES_ENABLED = 'true';
    await expect(sendUserInvite('not-a-uuid')).rejects.toThrow('User not found');
  });
});

describe('the caller still comes first', () => {
  it('refuses an anonymous caller before looking at the id', async () => {
    jest
      .mocked(getUserWithRolesSSR)
      .mockResolvedValue({ user: null, profileId: '' } as Awaited<
        ReturnType<typeof getUserWithRolesSSR>
      >);
    await expect(sendUserInvite('not-a-uuid')).rejects.toThrow(
      'Unauthorized: Authentication required'
    );
    await expect(deleteUser('not-a-uuid')).rejects.toThrow('Unauthorized');
  });
});
