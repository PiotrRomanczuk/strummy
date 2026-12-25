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
    isActive: true,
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

const STORAGE = 'https://proj.supabase.co';
const GOOD_AVATAR = `${STORAGE}/storage/v1/object/public/avatars/user-1/avatar.png`;

const savedEnv = { ...process.env };
beforeAll(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = STORAGE;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
});
afterAll(() => {
  process.env = savedEnv;
});

/** Wires `update(...).eq().select().single()`; returns what `update` received. */
const wireUpdate = (row: Record<string, unknown> = mockProfile) => {
  mockUpdate.mockReturnValue({
    eq: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data: row, error: null }),
      }),
    }),
  });
  return mockUpdate;
};

/** Wires the read of the stored name halves (`select().eq().single()`). */
const wireStoredName = (first: string | null, last: string | null) =>
  mockSelect.mockReturnValue({
    eq: jest.fn().mockReturnValue({
      single: jest.fn().mockResolvedValue({
        data: { first_name: first, last_name: last },
        error: null,
      }),
    }),
  });

const put = (body: unknown) => PUT(putRequest(JSON.stringify(body)));
const sent = () => mockUpdate.mock.calls[0][0] as Record<string, unknown>;

describe('Users Profile API - PUT', () => {
  it('returns 401 when not authenticated', async () => {
    signedOut();
    const response = await put({ full_name: 'New Name' });
    expect(response.status).toBe(401);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('returns 403 for a demo account', async () => {
    signedIn(true);
    const response = await put({ full_name: 'New Name' });
    expect(response.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('returns 400 for invalid body', async () => {
    signedIn();
    const response = await PUT(putRequest('not json', false));
    expect(response.status).toBe(400);
  });

  it.each([
    ['empty body', {}],
    ['an array', []],
    ['null', null],
  ])('returns 400 for %s', async (_label, body) => {
    signedIn();
    expect((await put(body)).status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each(['is_admin', 'is_teacher', 'is_student', 'is_active', 'parent_id', 'student_status'])(
    'refuses a body that names %s, and writes nothing',
    async (key) => {
      signedIn();
      const response = await put({
        full_name: 'Jane',
        [key]: key === 'student_status' ? 'x' : true,
      });
      expect(response.status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    }
  );

  it.each(['email', 'user_id', 'id', 'lesson_rate', 'notes', 'private_note', 'is_development'])(
    'refuses a body that names %s, and writes nothing',
    async (key) => {
      signedIn();
      expect((await put({ phone: '123456', [key]: 'x' })).status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    }
  );

  it('updates profile with valid fields', async () => {
    signedIn();
    wireUpdate({ ...mockProfile, full_name: 'Jane Updated' });
    const response = await put({ full_name: 'Jane Updated' });
    expect(response.status).toBe(200);
    expect((await response.json()).full_name).toBe('Jane Updated');
    expect(sent()).toEqual({ full_name: 'Jane Updated' });
  });

  describe('name', () => {
    it('derives full_name from first and last when full_name is not sent', async () => {
      signedIn();
      wireUpdate();
      expect((await put({ first_name: ' Jane ', last_name: 'Doe' })).status).toBe(200);
      expect(sent()).toEqual({ first_name: 'Jane', last_name: 'Doe', full_name: 'Jane Doe' });
    });

    it('uses the stored other half when only one of the two is sent', async () => {
      signedIn();
      wireUpdate();
      wireStoredName('Old', 'Doe');
      expect((await put({ first_name: 'Jane' })).status).toBe(200);
      expect(sent()).toEqual({ first_name: 'Jane', full_name: 'Jane Doe' });
    });

    it('keeps an explicit full_name as given', async () => {
      signedIn();
      wireUpdate();
      await put({ first_name: 'Jane', last_name: 'Doe', full_name: 'Dr Jane Doe' });
      expect(sent().full_name).toBe('Dr Jane Doe');
    });

    it('stores null full_name when both halves are cleared', async () => {
      signedIn();
      wireUpdate();
      await put({ first_name: '  ', last_name: '' });
      expect(sent()).toEqual({ first_name: '', last_name: '', full_name: null });
    });

    it.each([
      ['empty full_name', { full_name: '' }],
      ['whitespace full_name', { full_name: '   ' }],
      ['121-char full_name', { full_name: 'a'.repeat(121) }],
      ['101-char first_name', { first_name: 'a'.repeat(101), last_name: 'x' }],
      ['101-char last_name', { first_name: 'x', last_name: 'a'.repeat(101) }],
      ['derived name over 120', { first_name: 'a'.repeat(100), last_name: 'b'.repeat(100) }],
      ['non-string name', { full_name: 5 }],
    ])('rejects %s', async (_label, body) => {
      signedIn();
      wireStoredName('x', 'y');
      expect((await put(body)).status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it('accepts a 120-char full_name', async () => {
      signedIn();
      wireUpdate();
      expect((await put({ full_name: 'a'.repeat(120) })).status).toBe(200);
    });
  });

  describe('phone', () => {
    it.each(['+48 600 700 800', '600-700-800', '(22) 123 4567', '123456789', ''])(
      'accepts %p',
      async (phone) => {
        signedIn();
        wireUpdate();
        expect((await put({ phone })).status).toBe(200);
      }
    );

    it.each(['abc', 'call me', '12<script>', '1'.repeat(51)])('rejects %p', async (phone) => {
      signedIn();
      expect((await put({ phone })).status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe('avatar_url', () => {
    it('accepts an upload from the project storage', async () => {
      signedIn();
      wireUpdate();
      expect((await put({ avatar_url: GOOD_AVATAR })).status).toBe(200);
      expect(sent()).toEqual({ avatar_url: GOOD_AVATAR });
    });

    it.each([null, ''])('clears the picture for %p', async (avatar_url) => {
      signedIn();
      wireUpdate();
      expect((await put({ avatar_url })).status).toBe(200);
      expect(sent()).toEqual({ avatar_url: null });
    });

    it.each([
      ['javascript:', 'javascript:alert(1)'],
      ['data:', 'data:image/png;base64,AAAA'],
      ['ftp:', 'ftp://proj.supabase.co/storage/v1/object/public/avatars/a.png'],
      ['file:', 'file:///etc/passwd'],
      ['other host', 'https://evil.example.com/storage/v1/object/public/avatars/a.png'],
      ['look-alike host', `${STORAGE}.evil.com/storage/v1/object/public/avatars/a.png`],
      ['credentials in URL', 'https://x:y@proj.supabase.co/storage/v1/object/public/avatars/a.png'],
      ['http on an https origin', 'http://proj.supabase.co/storage/v1/object/public/avatars/a.png'],
      ['another bucket', `${STORAGE}/storage/v1/object/public/songs/a.png`],
      ['not a URL', 'just text'],
      ['over-long', `${GOOD_AVATAR}?${'a'.repeat(500)}`],
      ['a number', 5],
    ])('rejects %s', async (_label, avatar_url) => {
      signedIn();
      expect((await put({ avatar_url })).status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe('avatar_url while uploading is switched off', () => {
    const EXTERNAL = 'https://cdn.example.com/me.png';
    beforeEach(() => {
      process.env.NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED = 'false';
    });
    afterEach(() => {
      delete process.env.NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED;
    });

    it.each([EXTERNAL, GOOD_AVATAR])('accepts the https address %s', async (avatar_url) => {
      signedIn();
      wireUpdate();
      expect((await put({ avatar_url })).status).toBe(200);
      expect(sent()).toEqual({ avatar_url });
    });

    it.each([null, ''])('clears the picture for %p', async (avatar_url) => {
      signedIn();
      wireUpdate();
      expect((await put({ avatar_url })).status).toBe(200);
      expect(sent()).toEqual({ avatar_url: null });
    });

    it.each([
      ['plain http', 'http://cdn.example.com/me.png'],
      ['javascript:', 'javascript:alert(1)'],
      ['data:', 'data:image/png;base64,AAAA'],
      ['credentials in URL', 'https://x:y@cdn.example.com/me.png'],
      ['not a URL', 'just text'],
      ['over-long', `${EXTERNAL}?${'a'.repeat(500)}`],
    ])('rejects %s', async (_label, avatar_url) => {
      signedIn();
      expect((await put({ avatar_url })).status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  it('refuses an address outside the project storage while uploading is on', async () => {
    signedIn();
    expect((await put({ avatar_url: 'https://cdn.example.com/me.png' })).status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  describe('locale', () => {
    it.each(['en', 'pl'])('accepts %s', async (locale) => {
      signedIn();
      wireUpdate();
      expect((await put({ locale })).status).toBe(200);
      expect(sent()).toEqual({ locale });
    });

    it.each(['de', '', 'PL', null, 1])('rejects %p', async (locale) => {
      signedIn();
      expect((await put({ locale })).status).toBe(400);
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe('failures', () => {
    it('answers a database error with fixed text', async () => {
      signedIn();
      mockUpdate.mockReturnValue({
        eq: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: null,
              error: { code: '42501', message: 'secret table detail' },
            }),
          }),
        }),
      });
      const response = await put({ phone: '123456' });
      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(JSON.stringify(await response.json())).not.toContain('secret table detail');
    });
  });
});
