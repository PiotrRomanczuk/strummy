/**
 * @jest-environment node
 */

import type { User } from '@supabase/supabase-js';
import { canConnectGoogle } from './google-integration-access';
import { loadAuthedProfile } from '@/lib/auth/loadAuthedProfile';

jest.mock('server-only', () => ({}));
// The profile read is the only input; the real read is exercised by the callback's .rls suite.
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));

const load = loadAuthedProfile as jest.MockedFunction<typeof loadAuthedProfile>;
const user = { id: 'auth-1' } as User;

function profileWith(
  roles: { isAdmin?: boolean; isTeacher?: boolean; isStudent?: boolean },
  isActive = true
) {
  return {
    user,
    profileId: 'profile-1',
    roles: { isAdmin: false, isTeacher: false, isStudent: false, ...roles },
    flags: { isParent: false, isDevelopment: false },
    isActive,
  };
}

describe('canConnectGoogle', () => {
  it('allows admins and teachers', async () => {
    load.mockResolvedValueOnce(profileWith({ isAdmin: true }));
    await expect(canConnectGoogle(user)).resolves.toBe(true);
    load.mockResolvedValueOnce(profileWith({ isTeacher: true }));
    await expect(canConnectGoogle(user)).resolves.toBe(true);
  });

  it('refuses a student', async () => {
    load.mockResolvedValueOnce(profileWith({ isStudent: true }));
    await expect(canConnectGoogle(user)).resolves.toBe(false);
  });

  it('refuses a deactivated teacher (OpenProject #4060)', async () => {
    load.mockResolvedValueOnce(profileWith({ isTeacher: true }, false));
    await expect(canConnectGoogle(user)).resolves.toBe(false);
  });

  it('refuses a user without a profile', async () => {
    load.mockResolvedValueOnce(null);
    await expect(canConnectGoogle(user)).resolves.toBe(false);
  });
});
