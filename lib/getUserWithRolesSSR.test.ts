/**
 * getUserWithRolesSSR as an adapter: who counts as signed in, and which flag of
 * the loaded profile lands in which field. The lookup itself is proven in
 * lib/auth/loadAuthedProfile.test.ts and, on the real database, in
 * lib/auth/deactivated-access.rls.test.ts.
 */

import { CONTACT } from '@/app/privacy/privacy.data';
import { loadAuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createClient } from '@/lib/supabase/server';

jest.mock('@/lib/supabase/server');
jest.mock('@/lib/auth/loadAuthedProfile');

const getUser = jest.fn();
const mockLoad = jest.mocked(loadAuthedProfile);

const SIGNED_OUT = {
  user: null,
  profileId: '',
  isAdmin: false,
  isTeacher: false,
  isStudent: false,
  isParent: false,
  isDevelopment: false,
};
const USER = { id: 'auth-id', email: 'person@example.test' };
const NO_ROLES = { isAdmin: false, isTeacher: false, isStudent: false };
const NO_FLAGS = { isParent: false, isDevelopment: false };

const signedInAs = (user: typeof USER | null) =>
  getUser.mockResolvedValue({ data: { user }, error: null });

beforeEach(() => {
  jest.clearAllMocks();
  (createClient as jest.Mock).mockResolvedValue({ auth: { getUser } });
});

describe('getUserWithRolesSSR', () => {
  // One flag at a time, so two swapped fields cannot cancel out; then the accounts
  // that hold two roles, where the admin role must not hide the other one.
  it.each([
    ['isAdmin', { isAdmin: true }, {}],
    ['isTeacher', { isTeacher: true }, {}],
    ['isStudent', { isStudent: true }, {}],
    ['isParent', {}, { isParent: true }],
    ['isDevelopment', {}, { isDevelopment: true }],
    ['isAdmin and isTeacher', { isAdmin: true, isTeacher: true }, {}],
    ['isAdmin and isStudent', { isAdmin: true, isStudent: true }, {}],
  ])('surfaces %s, and nothing else', async (_fields, roles, flags) => {
    signedInAs(USER);
    mockLoad.mockResolvedValue({
      user: USER,
      profileId: 'profile-id',
      roles: { ...NO_ROLES, ...roles },
      flags: { ...NO_FLAGS, ...flags },
      isActive: true,
    });

    // The profile's own id, never the auth id: callers filter domain rows by it.
    expect(await getUserWithRolesSSR()).toEqual({
      ...SIGNED_OUT,
      user: USER,
      profileId: 'profile-id',
      ...roles,
      ...flags,
    });
  });

  // The owner's address too: a role once came from the address alone.
  it.each([
    ['any address', USER.email],
    ['the address of the owner', CONTACT],
  ])('gives %s no role without a profile', async (_whose, email) => {
    signedInAs({ ...USER, email });
    mockLoad.mockResolvedValue(null);

    expect(await getUserWithRolesSSR()).toEqual({
      ...SIGNED_OUT,
      user: expect.objectContaining({ id: USER.id, email }),
    });
  });

  // OpenProject #4060: a session issued before the deactivation passes no
  // check built on this, the action gate among them.
  it('answers a deactivated profile as no user at all, not as a user without a profile', async () => {
    signedInAs(USER);
    mockLoad.mockResolvedValue({
      user: USER,
      profileId: 'profile-gone',
      roles: { isAdmin: true, isTeacher: true, isStudent: false },
      flags: NO_FLAGS,
      isActive: false,
    });

    await expect(getUserWithRolesSSR()).resolves.toEqual(SIGNED_OUT);
  });

  it('throws when the profile lookup fails: an outage must not read as "no roles"', async () => {
    signedInAs(USER);
    mockLoad.mockRejectedValue(new Error('profile lookup failed: connection reset'));

    await expect(getUserWithRolesSSR()).rejects.toThrow('profile lookup failed: connection reset');
  });

  it.each([
    ['nobody is signed in', null],
    ['the auth server refuses the session', { message: 'Auth error' }],
  ])('answers signed out when %s', async (_case, error) => {
    getUser.mockResolvedValue({ data: { user: null }, error });

    expect(await getUserWithRolesSSR()).toEqual(SIGNED_OUT);
  });
});
