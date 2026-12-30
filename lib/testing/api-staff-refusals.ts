/**
 * Who calls a route in a unit test, through the REAL `withApiAuth`: only the
 * two layers under it are replaced, so the role gate, the demo block and the
 * API-key rule are the ones production runs. No Supabase is mocked.
 *
 * The test file mocks the two modules (jest hoists `jest.mock` per file):
 *
 * ```ts
 * jest.mock('server-only', () => ({}));
 * jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
 * jest.mock('@/lib/auth/loadAuthedProfile', () => ({
 *   loadAuthedProfile: jest.fn(),
 *   hasRole: (roles: Record<string, boolean>, role: string) =>
 *     roles[`is${role[0].toUpperCase()}${role.slice(1)}`],
 * }));
 * ```
 *
 * then `asCaller('student')` before each request.
 */
import { authenticateRequest } from '@/lib/auth/api-auth';
import { loadAuthedProfile, type AuthedProfile } from '@/lib/auth/loadAuthedProfile';

export type Caller =
  'anonymous' | 'no-role' | 'student' | 'teacher' | 'admin' | 'demo-teacher' | 'demo-admin';

/** The auth user id and profile id every caller below has. */
export const CALLER_AUTH_ID = 'auth-caller-1';
export const CALLER_PROFILE_ID = 'profile-caller-1';

/**
 * The role table of a staff-only write: anonymous 401; a profile with no role,
 * a student and (when `demoBlocked`) a demo teacher and a demo admin 403. The
 * demo admin is the one the demo block itself refuses on an admin-only route. `call` sends the
 * request as the caller `asCaller` set up.
 */
export function describeStaffRefusals(
  label: string,
  call: () => Promise<Response>,
  { demoBlocked = true }: { demoBlocked?: boolean } = {}
): void {
  describe(`${label}: who is refused`, () => {
    it('401 for an anonymous caller', async () => {
      asCaller('anonymous');
      expect((await call()).status).toBe(401);
    });
    it.each(['no-role', 'student'] as const)('403 for %s', async (caller) => {
      asCaller(caller);
      expect((await call()).status).toBe(403);
    });
    if (demoBlocked) {
      it.each(['demo-teacher', 'demo-admin'] as const)('403 for %s', async (caller) => {
        asCaller(caller);
        expect((await call()).status).toBe(403);
      });
    }
  });
}

export function asCaller(caller: Caller): void {
  if (caller === 'anonymous') {
    jest
      .mocked(authenticateRequest)
      .mockResolvedValue({ user: null, error: 'Unauthorized', status: 401 });
    return;
  }
  const user = { id: CALLER_AUTH_ID, email: 'caller@example.test' } as AuthedProfile['user'];
  jest.mocked(authenticateRequest).mockResolvedValue({ user, status: 200, via: 'session' });
  jest.mocked(loadAuthedProfile).mockResolvedValue({
    user,
    profileId: CALLER_PROFILE_ID,
    isActive: true,
    roles: {
      isAdmin: caller === 'admin' || caller === 'demo-admin',
      isTeacher: caller === 'teacher' || caller === 'demo-teacher',
      isStudent: caller === 'student',
    },
    flags: { isParent: false, isDevelopment: caller.startsWith('demo-') },
  });
}
