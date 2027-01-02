/**
 * @jest-environment node
 *
 * Edge cases of requireBillingTeacher. Billing writes go through the service
 * role, so this check is the whole access control: every write is pinned to
 * the teacherId it returns. The real test-account guard runs.
 */
import type { User } from '@supabase/supabase-js';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { requireBillingTeacher } from '../billing-auth';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

type Session = Awaited<ReturnType<typeof getUserWithRolesSSR>>;

const AUTH_ID = 'auth-0000-sign-in-id';
const PROFILE_ID = 'profile-1111-own-id';
const USER = { id: AUTH_ID, email: 'teacher@example.com' } as User;

const session = (overrides: Partial<Session> = {}): Session => ({
  user: USER,
  profileId: PROFILE_ID,
  isAdmin: false,
  isTeacher: false,
  isStudent: false,
  isParent: false,
  isDevelopment: false,
  ...overrides,
});

const signIn = (overrides: Partial<Session> = {}) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue(session(overrides));

describe('requireBillingTeacher — who is refused', () => {
  it.each<[string, Partial<Session>]>([
    ['no signed-in user', { user: null, profileId: '' }],
    ['a sign-in without a profile row', { profileId: '' }],
    ['a student who is also a parent', { isStudent: true, isParent: true }],
    ['a teacher who is not an admin', { isTeacher: true }],
    ['a profile with no role at all', {}],
    [
      'role flags that are null instead of false',
      { isAdmin: null as unknown as boolean, isTeacher: null as unknown as boolean },
    ],
  ])('%s', async (_label, overrides) => {
    signIn(overrides);

    const result = await requireBillingTeacher();

    expect(result).toHaveProperty('error');
    expect(result).not.toHaveProperty('teacherId');
  });

  it('never resolves to a teacher when loading the session fails', async () => {
    jest.mocked(getUserWithRolesSSR).mockRejectedValue(new Error('profile lookup failed'));

    const result = await requireBillingTeacher().then(
      (value) => value,
      () => null
    );

    expect(result === null || 'error' in result).toBe(true);
  });
});

describe('requireBillingTeacher — who passes, pinned to their own profile', () => {
  it('lets an admin without the teacher flag through, marked as admin', async () => {
    signIn({ isAdmin: true });

    await expect(requireBillingTeacher()).resolves.toEqual({
      teacherId: PROFILE_ID,
      isAdmin: true,
    });
  });

  it('pins the admin to the profile id, never the sign-in id', async () => {
    signIn({ isAdmin: true, isTeacher: true });

    const result = await requireBillingTeacher();

    expect(AUTH_ID).not.toBe(PROFILE_ID);
    expect(result).toEqual({ teacherId: PROFILE_ID, isAdmin: true });
  });
});

describe('requireBillingTeacher — demo and test accounts', () => {
  const original = process.env.DEMO_WRITES_ENABLED;

  afterEach(() => {
    if (original === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = original;
  });

  it('blocks a test-account admin when DEMO_WRITES_ENABLED is "TRUE" rather than "true"', async () => {
    process.env.DEMO_WRITES_ENABLED = 'TRUE';
    signIn({ isAdmin: true, isTeacher: true, isDevelopment: true });

    await expect(requireBillingTeacher()).resolves.toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
  });

  it('lets a test-account admin through only when DEMO_WRITES_ENABLED is exactly "true"', async () => {
    process.env.DEMO_WRITES_ENABLED = 'true';
    signIn({ isAdmin: true, isDevelopment: true });

    await expect(requireBillingTeacher()).resolves.toEqual({
      teacherId: PROFILE_ID,
      isAdmin: true,
    });
  });
});
