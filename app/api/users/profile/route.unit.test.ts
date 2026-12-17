/**
 * @jest-environment node
 *
 * The real `withApiAuth` runs; only the session lookup and the profile load
 * are mocked, so 401 / 403 come from the gate itself.
 */
import type { User } from '@supabase/supabase-js';
import { GET, PUT } from './route';
import { authenticateRequest, type AuthResult } from '@/lib/auth/api-auth';
import { loadAuthedProfile, type AuthedProfile } from '@/lib/auth/loadAuthedProfile';

jest.mock('@/lib/supabase/server');
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));

const mockSelect = jest.fn();
const mockUpdate = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn().mockResolvedValue({
    from: jest.fn(() => ({
      select: mockSelect,
      update: mockUpdate,
    })),
  }),
}));

const USER = { id: 'user-1', email: 'user@example.com' } as User;

const mockProfile = {
  id: 'user-1',
  email: 'user@example.com',
  full_name: 'John Doe',
  phone: '123456789',
  avatar_url: null,
  is_admin: false,
  is_teacher: false,
  is_student: true,
  is_active: true,
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

const signedIn = (isDevelopment = false) => {
  jest
    .mocked(authenticateRequest)
    .mockResolvedValue({ user: USER, via: 'session' } as unknown as AuthResult);
  jest.mocked(loadAuthedProfile).mockResolvedValue({
    user: USER,
    profileId: 'profile-1',
    roles: { isAdmin: false, isTeacher: false, isStudent: true },
    flags: { isParent: false, isDevelopment },
  } as AuthedProfile);
};

const signedOut = () =>
  jest
    .mocked(authenticateRequest)
    .mockResolvedValue({ user: null, error: 'Unauthorized', status: 401 } as AuthResult);

const getRequest = () => new Request('http://localhost/api/users/profile');
const putRequest = (body: string, json = true) =>
  new Request('http://localhost/api/users/profile', {
    method: 'PUT',
    headers: json ? { 'Content-Type': 'application/json' } : undefined,
    body,
  });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Users Profile API - GET', () => {
  it('returns 401 when not authenticated', async () => {
    signedOut();
    const response = await GET(getRequest());
    expect(response.status).toBe(401);
  });

  it('returns the authenticated user profile', async () => {
    signedIn();
    mockSelect.mockReturnValue({
      eq: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data: mockProfile, error: null }),
      }),
    });

    const response = await GET(getRequest());
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.id).toBe('user-1');
    expect(data.full_name).toBe('John Doe');
  });

  it('lets a demo account read its profile', async () => {
    signedIn(true);
    mockSelect.mockReturnValue({
      eq: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data: mockProfile, error: null }),
      }),
    });

    const response = await GET(getRequest());
    expect(response.status).toBe(200);
  });
});

describe('Users Profile API - PUT', () => {
  it('returns 401 when not authenticated', async () => {
    signedOut();
    const response = await PUT(putRequest(JSON.stringify({ full_name: 'New Name' })));
    expect(response.status).toBe(401);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('returns 403 for a demo account', async () => {
    signedIn(true);
    const response = await PUT(putRequest(JSON.stringify({ full_name: 'New Name' })));
    expect(response.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid body', async () => {
    signedIn();
    const response = await PUT(putRequest('not json', false));
    expect(response.status).toBe(400);
  });

  it('returns 400 when no fields provided', async () => {
    signedIn();
    const response = await PUT(putRequest(JSON.stringify({})));
    expect(response.status).toBe(400);
  });

  it('rejects role escalation fields silently', async () => {
    signedIn();
    // Attempting to set is_admin should be ignored by Zod (not in schema)
    const response = await PUT(putRequest(JSON.stringify({ is_admin: true })));
    // No valid fields = 400
    expect(response.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('updates profile with valid fields', async () => {
    signedIn();
    const updatedProfile = { ...mockProfile, full_name: 'Jane Updated' };

    mockUpdate.mockReturnValue({
      eq: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({ data: updatedProfile, error: null }),
        }),
      }),
    });

    const response = await PUT(putRequest(JSON.stringify({ full_name: 'Jane Updated' })));
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.full_name).toBe('Jane Updated');
  });
});
