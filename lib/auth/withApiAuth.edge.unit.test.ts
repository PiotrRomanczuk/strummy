/**
 * @jest-environment node
 *
 * Edge cases of lib/auth/withApiAuth.ts. `authenticateRequest` and the
 * database are mocked; the real `loadAuthedProfile` and `hasRole` run, so the
 * profile row below is what the wrapper actually decides on.
 */
import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { authenticateRequest, type AuthResult } from '@/lib/auth/api-auth';
import type { AuthedProfile, Role } from '@/lib/auth/loadAuthedProfile';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiAuth } from './withApiAuth';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));

const mockContexts: Array<Record<string, unknown>> = [];
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn() },
  generateRequestId: () => 'req-generated',
  runWithRequestContext: (context: Record<string, unknown>, fn: () => unknown) => {
    mockContexts.push(context);
    return fn();
  },
}));

const AUTH_ID = 'auth-0000-sign-in-id';
const PROFILE_ID = 'profile-1111-own-id';
const USER = { id: AUTH_ID, email: 'someone@example.com' } as User;

type Flag = boolean | null;
type ProfileRow = {
  id: string;
  is_admin: Flag;
  is_teacher: Flag;
  is_student: Flag;
  is_parent: Flag;
  is_development: Flag;
  is_active?: boolean;
  deleted_at?: string | null;
};

const row = (flags: Partial<Omit<ProfileRow, 'id'>> = {}): ProfileRow => ({
  id: PROFILE_ID,
  is_admin: false,
  is_teacher: false,
  is_student: false,
  is_parent: false,
  is_development: false,
  ...flags,
});

function authAs(result: AuthResult) {
  jest.mocked(authenticateRequest).mockResolvedValue(result);
}

function profileLookup(result: { data: ProfileRow | null; error: { message: string } | null }) {
  const eq = jest.fn(() => ({ maybeSingle: () => Promise.resolve(result) }));
  const from = jest.fn(() => ({ select: () => ({ eq }) }));
  jest
    .mocked(createAdminClient)
    .mockReturnValue({ from } as unknown as ReturnType<typeof createAdminClient>);
  return { eq };
}

const handler = jest.fn(async (authed: AuthedProfile) =>
  NextResponse.json({ id: authed.profileId })
);
const request = () => new Request('http://localhost:3000/api/lessons');

beforeEach(() => {
  mockContexts.length = 0;
});

describe('withApiAuth — refusals before the handler', () => {
  it.each([
    ['an unauthenticated request', 401, 'Unauthorized - no valid session or API key'],
    ['a key whose owner was deleted', 404, 'User not found'],
  ])('passes %s through as %i without a profile lookup', async (_label, status, error) => {
    authAs({ user: null, status, error });

    const response = await withApiAuth(request(), handler);

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it('refuses a signed-in account that has no profile row', async () => {
    authAs({ user: USER, status: 200 });
    profileLookup({ data: null, error: null });

    const response = await withApiAuth(request(), handler);

    expect(response.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<ProfileRow>]>([
    ['a deactivated profile', { is_active: false, deleted_at: '2026-12-23T10:00:00Z' }],
    ['a soft-deleted profile', { deleted_at: '2026-12-23T10:00:00Z' }],
  ])('refuses %s with 401, whatever its roles (OpenProject #4060)', async (_label, state) => {
    authAs({ user: USER, status: 200, via: 'session' });
    profileLookup({ data: row({ is_admin: true, ...state }), error: null });

    const response = await withApiAuth(request(), handler);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Unauthorized' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('never runs the handler when the profile lookup fails', async () => {
    authAs({ user: USER, status: 200 });
    profileLookup({ data: null, error: { message: 'connection reset' } });

    const response = await withApiAuth(request(), handler);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Internal server error' });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('withApiAuth — required role against every role mix', () => {
  it.each<[string, Partial<ProfileRow>, Role, number]>([
    ['admin only (admin does not imply teacher)', { is_admin: true }, 'teacher', 403],
    ['parent only', { is_parent: true }, 'student', 403],
    ['every flag null', { is_admin: null, is_teacher: null, is_student: null }, 'admin', 403],
    ['admin and teacher', { is_admin: true, is_teacher: true }, 'teacher', 200],
  ])('%s, %s required → %i', async (_label, flags, requiredRole, status) => {
    authAs({ user: USER, status: 200 });
    profileLookup({ data: row(flags), error: null });

    const response = await withApiAuth(request(), handler, { requiredRole });

    expect(response.status).toBe(status);
    expect(handler).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
  });

  it('refuses a role name the wrapper does not know, even for an admin', async () => {
    authAs({ user: USER, status: 200 });
    profileLookup({
      data: row({ is_admin: true, is_teacher: true, is_parent: true }),
      error: null,
    });

    const response = await withApiAuth(request(), handler, {
      requiredRole: 'parent' as unknown as Role,
    });

    expect(response.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('withApiAuth — what the handler receives', () => {
  it('turns null role flags into false, never into a truthy or missing value', async () => {
    authAs({ user: USER, status: 200 });
    profileLookup({
      data: row({ is_admin: null, is_teacher: null, is_student: null, is_parent: null }),
      error: null,
    });

    await withApiAuth(request(), handler);

    const [authed] = handler.mock.calls[0];
    expect(authed.roles).toEqual({ isAdmin: false, isTeacher: false, isStudent: false });
    expect(authed.flags).toEqual({ isParent: false, isDevelopment: false });
  });

  it('keeps the sign-in id and the profile id apart', async () => {
    authAs({ user: USER, status: 200 });
    const { eq } = profileLookup({ data: row({ is_teacher: true }), error: null });

    await withApiAuth(request(), handler);

    const [authed] = handler.mock.calls[0];
    expect(eq).toHaveBeenCalledWith('user_id', AUTH_ID);
    expect(authed.profileId).toBe(PROFILE_ID);
    expect(authed.user.id).toBe(AUTH_ID);
    expect(mockContexts.at(-1)).toMatchObject({ userId: AUTH_ID, role: 'teacher' });
  });
});
