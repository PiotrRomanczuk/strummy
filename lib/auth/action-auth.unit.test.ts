/**
 * @jest-environment node
 *
 * lib/auth/action-auth.ts — the server-action gate. Only the session lookup
 * is mocked; role checks, the demo block and the logger context are real.
 */
import type { User } from '@supabase/supabase-js';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getRequestContext } from '@/lib/logger';
import { TEST_ACCOUNT_MUTATION_ERROR as DEMO_ERROR } from '@/lib/auth/test-account-guard';
import {
  ACTION_FORBIDDEN,
  ACTION_UNAUTHORIZED,
  authorizeAction,
  requireActionCaller,
  runAction,
  type ActionAuthOptions,
  type ActionRole,
} from './action-auth';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

type Session = Awaited<ReturnType<typeof getUserWithRolesSSR>>;
const USER = { id: 'auth-id-1' } as User;
const ROLES: ActionRole[] = ['admin', 'teacher', 'student', 'parent'];
const FLAG = { admin: 'isAdmin', teacher: 'isTeacher', student: 'isStudent', parent: 'isParent' };

function signIn(held: readonly ActionRole[] = [], extra: Partial<Session> = {}) {
  const flags = Object.fromEntries(ROLES.map((role) => [FLAG[role], held.includes(role)]));
  const session = { user: USER, profileId: 'profile-id-1', isDevelopment: false, ...flags };
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({ ...session, ...extra } as Session);
}

/** Every subset of the four roles. */
const SUBSETS = Array.from({ length: 16 }, (_, mask) => ROLES.filter((_, i) => mask & (1 << i)));

afterEach(() => {
  delete process.env.DEMO_WRITES_ENABLED;
});

describe('authorizeAction', () => {
  it.each([
    ['a visitor with no session', { user: null, profileId: '' }],
    ['an account without a profile', { profileId: '' }],
  ])('refuses %s', async (_who, session) => {
    signIn(['admin'], session as Partial<Session>);
    await expect(authorizeAction()).resolves.toEqual({ error: ACTION_UNAUTHORIZED });
  });

  it('lets any profile in when no roles are asked for, and hands over the caller', async () => {
    signIn();
    await expect(authorizeAction()).resolves.toEqual({
      caller: expect.objectContaining({ user: USER, profileId: 'profile-id-1' }),
    });
  });

  describe.each(SUBSETS.map((held) => [held.join('+') || 'no role', held] as const))(
    'a caller holding %s',
    (_label, held) => {
      it.each(ROLES)('passes roles: [%s] only when it holds that role', async (role) => {
        signIn(held);
        const result = await authorizeAction({ roles: [role] });
        expect(result).toEqual(
          held.includes(role) ? { caller: expect.anything() } : { error: ACTION_FORBIDDEN }
        );
      });

      it('is refused by an empty role list', async () => {
        signIn(held);
        await expect(authorizeAction({ roles: [] })).resolves.toEqual({ error: ACTION_FORBIDDEN });
      });
    }
  );

  it('accepts any one of several roles', async () => {
    signIn(['teacher']);
    await expect(authorizeAction({ roles: ['admin', 'teacher'] })).resolves.toHaveProperty(
      'caller'
    );
  });

  const allowed = { caller: expect.anything() };
  it.each<[string, ActionAuthOptions, string, object]>([
    ['a write, before roles', { write: true, roles: ['teacher'] }, '', { error: DEMO_ERROR }],
    ['nothing on a read', { roles: ['student'] }, '', allowed],
    ['nothing with DEMO_WRITES_ENABLED', { write: true }, 'true', allowed],
  ])('refuses a demo account %s', async (_case, options, demoWrites, expected) => {
    process.env.DEMO_WRITES_ENABLED = demoWrites;
    signIn(['student'], { isDevelopment: true });
    await expect(authorizeAction(options)).resolves.toEqual(expected);
  });
});

describe('runAction', () => {
  it.each([
    [['admin', 'teacher', 'parent'], 'admin'],
    [['teacher', 'student'], 'teacher'],
    [['student', 'parent'], 'student'],
    [['parent'], 'parent'],
    [[], undefined],
  ] as const)('runs the body with %j in the log context as %s', async (held, role) => {
    signIn(held);
    const result = await runAction({}, async (caller) => ({ seen: getRequestContext(), caller }));
    expect(result).toEqual({
      seen: { requestId: expect.any(String), userId: USER.id, profileId: 'profile-id-1', role },
      caller: expect.objectContaining({ profileId: 'profile-id-1' }),
    });
    expect(getRequestContext()).toBeUndefined();
  });

  it('returns { error } on refusal without running the body', async () => {
    signIn(['student']);
    const body = jest.fn();
    await expect(runAction({ roles: ['teacher'] }, body)).resolves.toEqual({
      error: ACTION_FORBIDDEN,
    });
    expect(body).not.toHaveBeenCalled();
  });

  it('builds the refusal with onDenied when given', async () => {
    signIn([], { user: null, profileId: '' });
    const denied = (error: string) => ({ success: false, error });
    await expect(runAction({}, async () => ({ success: true }), denied)).resolves.toEqual({
      success: false,
      error: ACTION_UNAUTHORIZED,
    });
  });

  it('lets an error thrown by the body through', async () => {
    signIn();
    const boom = new Error('NEXT_REDIRECT');
    await expect(runAction({}, async () => Promise.reject(boom))).rejects.toBe(boom);
  });
});

describe('requireActionCaller', () => {
  const texts = { unauthorized: 'Sign in first', forbidden: 'Teachers only' };

  it('returns the caller when allowed', async () => {
    signIn(['teacher']);
    await expect(requireActionCaller({ roles: ['teacher'] }, texts)).resolves.toEqual(
      expect.objectContaining({ profileId: 'profile-id-1', isTeacher: true })
    );
  });

  it.each<[string, ActionRole[], Partial<Session>, string]>([
    ['no session', [], { user: null, profileId: '' }, texts.unauthorized],
    ['a missing role', ['student'], {}, texts.forbidden],
    ['a demo write', ['teacher'], { isDevelopment: true }, DEMO_ERROR],
  ])('throws the action text for %s', async (_case, held, extra, message) => {
    signIn(held, extra);
    await expect(requireActionCaller({ roles: ['teacher'], write: true }, texts)).rejects.toThrow(
      message
    );
  });
});
