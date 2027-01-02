import type { User } from '@supabase/supabase-js';
import type { AuthResult } from './api-auth';

// --- Mocks ---

const mockAuthenticateRequest = jest.fn<Promise<AuthResult>, [Request]>();
jest.mock('@/lib/auth/api-auth', () => ({
  authenticateRequest: (...args: [Request]) => mockAuthenticateRequest(...args),
}));

const mockFrom = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({ from: mockFrom })),
}));

/** The profiles the fake table holds; a query gets the one that matches its filter. */
function setupProfiles(...profiles: Record<string, unknown>[]) {
  mockFrom.mockReturnValue({
    select: () => ({
      eq: (column: string, value: unknown) => ({
        single: async () => {
          const found = profiles.find((profile) => profile[column] === value);
          return found
            ? { data: found, error: null }
            : { data: null, error: { message: 'No rows found' } };
        },
      }),
    }),
  });
}

// --- Helpers ---

function makeFakeUser(overrides?: Partial<User>): User {
  return {
    id: 'user-123',
    email: 'test@example.com',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2024-01-01T00:00:00Z',
    ...overrides,
  } as User;
}

function makeFakeRequest(): Request {
  return new Request('http://localhost/api/test', { method: 'GET' });
}

// Import after mocks are set up
import { withAuth } from './with-auth';
import { NextResponse } from 'next/server';

// --- Tests ---

describe('withAuth', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('authentication', () => {
    it('returns 401 when user is not authenticated', async () => {
      mockAuthenticateRequest.mockResolvedValue({
        user: null,
        error: 'Unauthorized - no valid session or API key',
        status: 401,
      });

      const handler = jest.fn();
      const response = await withAuth(makeFakeRequest(), handler);

      expect(response.status).toBe(401);
      const body = await response.json();
      expect(body.error).toBe('Unauthorized - no valid session or API key');
      expect(handler).not.toHaveBeenCalled();
    });

    it('returns the status from authenticateRequest on failure', async () => {
      mockAuthenticateRequest.mockResolvedValue({
        user: null,
        error: 'User not found',
        status: 404,
      });

      const handler = jest.fn();
      const response = await withAuth(makeFakeRequest(), handler);

      expect(response.status).toBe(404);
    });

    it('calls handler with authenticated user when no role required', async () => {
      const fakeUser = makeFakeUser();
      mockAuthenticateRequest.mockResolvedValue({
        user: fakeUser,
        status: 200,
      });

      const expectedResponse = NextResponse.json({ items: [] });
      const handler = jest.fn().mockResolvedValue(expectedResponse);

      const response = await withAuth(makeFakeRequest(), handler);

      expect(handler).toHaveBeenCalledWith(fakeUser);
      expect(response).toBe(expectedResponse);
    });

    it('uses "Unauthorized" as fallback error message', async () => {
      mockAuthenticateRequest.mockResolvedValue({
        user: null,
        error: undefined,
        status: 401,
      });

      const handler = jest.fn();
      const response = await withAuth(makeFakeRequest(), handler);

      const body = await response.json();
      expect(body.error).toBe('Unauthorized');
    });
  });

  describe('role-based authorization', () => {
    const fakeUser = makeFakeUser();
    const roles = ['admin', 'teacher', 'student'] as const;
    /** A profile that holds exactly `held`; `id` is the account id unless given. */
    const profileWith = (held: (typeof roles)[number], id = fakeUser.id) => ({
      id,
      user_id: fakeUser.id,
      ...Object.fromEntries(roles.map((role) => [`is_${role}`, role === held])),
    });

    beforeEach(() => {
      mockAuthenticateRequest.mockResolvedValue({ user: fakeUser, status: 200 });
    });

    it.each(roles)('lets only a %s through when that role is required', async (requiredRole) => {
      for (const held of roles) {
        setupProfiles(profileWith(held));
        const expectedResponse = NextResponse.json({ ok: true });
        const handler = jest.fn().mockResolvedValue(expectedResponse);

        const response = await withAuth(makeFakeRequest(), handler, { requiredRole });

        if (held === requiredRole) {
          expect(handler).toHaveBeenCalledWith(fakeUser);
          expect(response).toBe(expectedResponse);
        } else {
          expect(handler).not.toHaveBeenCalled();
          expect(response.status).toBe(403);
          expect(await response.json()).toEqual({
            error: `Forbidden. ${requiredRole} role required.`,
          });
        }
      }
    });

    it('returns 403 when profile is not found', async () => {
      setupProfiles();

      const handler = jest.fn();
      const response = await withAuth(makeFakeRequest(), handler, { requiredRole: 'admin' });

      expect(response.status).toBe(403);
      expect(handler).not.toHaveBeenCalled();
    });

    // The wrapper looks the profile up by its own id instead of the account id.
    it.failing('lets an admin through whose profile id differs from the account id', async () => {
      setupProfiles(profileWith('admin', 'profile-456'));

      const handler = jest.fn().mockResolvedValue(NextResponse.json({}));
      await withAuth(makeFakeRequest(), handler, { requiredRole: 'admin' });

      expect(handler).toHaveBeenCalledWith(fakeUser);
    });

    it('does not query profiles when no role is required', async () => {
      const handler = jest.fn().mockResolvedValue(NextResponse.json({}));
      await withAuth(makeFakeRequest(), handler);

      expect(mockFrom).not.toHaveBeenCalled();
    });
  });
});
