/**
 * Sign a caller in for a route test that runs the REAL `withApiAuth`.
 *
 * The test file mocks the two modules the wrapper reads, keeping `hasRole` real:
 *
 *   jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
 *   jest.mock('@/lib/auth/loadAuthedProfile', () => ({
 *     ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
 *     loadAuthedProfile: jest.fn(),
 *   }));
 *
 * `callAs` then decides who is calling, and `expectRoleTable` asserts the
 * route's role table: who is refused with 401 / 403 and who may pass.
 */
import type { SessionUser } from '@/lib/auth/session-user';
import { authenticateRequest } from '@/lib/auth/api-auth';
import { loadAuthedProfile } from '@/lib/auth/loadAuthedProfile';

export type Caller =
  | 'admin'
  | 'teacher'
  | 'student'
  | 'no-role'
  | 'anonymous'
  | 'demo-admin'
  | 'demo-teacher'
  | 'api-key-admin'
  | 'api-key-teacher';

const USER: SessionUser = {
  id: 'auth-id-1',
  email: 'caller@example.test',
  emailVerified: true,
  metadata: {},
  identities: [],
};

/** Make the next requests come from `caller`. */
export function callAs(caller: Caller): void {
  if (caller === 'anonymous') {
    jest.mocked(authenticateRequest).mockResolvedValue({
      user: null,
      error: 'Unauthorized',
      status: 401,
    });
    return;
  }
  const viaKey = caller.startsWith('api-key-');
  const role = viaKey ? caller.slice('api-key-'.length) : caller.replace('demo-', '');
  jest.mocked(authenticateRequest).mockResolvedValue({
    user: USER,
    status: 200,
    via: viaKey ? 'api-key' : 'session',
  });
  jest.mocked(loadAuthedProfile).mockResolvedValue({
    user: USER,
    profileId: 'profile-1',
    roles: {
      isAdmin: role === 'admin',
      isTeacher: role === 'teacher',
      isStudent: role === 'student',
    },
    flags: { isParent: false, isDevelopment: caller.startsWith('demo-') },
    isActive: true,
  });
}

type RoleTable = {
  /** Roles the route admits, as passed to `requiredRole`. */
  allowed: ReadonlyArray<'admin' | 'teacher'>;
  /** The route sets `allowApiKey: true`. */
  apiKey?: boolean;
  /** The route is POST/PUT/PATCH/DELETE: a demo account is refused. */
  mutating?: boolean;
};

/** Define the refusal tests of a route's role table. `call` invokes the route's handler. */
export function expectRoleTable(call: () => Promise<Response>, table: RoleTable): void {
  const refused: Array<[Caller, number]> = [
    ['anonymous', 401],
    ['student', 403],
    ['no-role', 403],
  ];
  if (!table.allowed.includes('teacher')) refused.push(['teacher', 403]);
  if (!table.apiKey) refused.push(['api-key-admin', 403], ['api-key-teacher', 403]);
  if (table.mutating) refused.push(['demo-admin', 403]);

  it.each(refused)('refuses %s with %i', async (caller, status) => {
    callAs(caller);
    const response = await call();
    expect(response.status).toBe(status);
  });
}
