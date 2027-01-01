/**
 * Song Request Server Actions Tests
 *
 * Tests for submitSongRequest and getSongRequests
 */

import {
  submitSongRequest,
  getSongRequests,
  reviewSongRequest,
  undoSongRequestReview,
  getPendingSongRequestCount,
} from '../song-requests';

// The review actions only gate and parse; the database work behind them runs
// against the real dev stack in app/actions/song-requests.rls.test.ts.
const mockMove = jest.fn();
const mockApprove = jest.fn();
const mockNotify = jest.fn();
jest.mock('@/lib/services/song-request-notify', () => ({
  notifySongRequested: (...args: unknown[]) => mockNotify(...args),
}));
const mockCount = jest.fn();
jest.mock('@/lib/services/song-request-review', () => {
  const actual = jest.requireActual('@/lib/services/song-request-review');
  return {
    ...actual,
    approveSongRequest: (...args: unknown[]) => mockApprove(...args),
    moveSongRequest: (...args: unknown[]) => mockMove(...args),
    countPendingSongRequests: () => mockCount(),
  };
});

// The real Zod schemas do the parsing; the override exists only to reach the
// defensive `?? 'Invalid form data'` fallback, which a real ZodError (always
// carrying at least one issue with a message) cannot produce.
let formParseOverride: { success: false; error: { issues: { message?: string }[] } } | null = null;
jest.mock('@/schemas/SongRequestSchema', () => {
  const actual = jest.requireActual('@/schemas/SongRequestSchema');
  return {
    ...actual,
    SongRequestFormSchema: {
      safeParse: (value: unknown) =>
        formParseOverride ?? actual.SongRequestFormSchema.safeParse(value),
    },
  };
});

// This action uses the bare `logger` singleton (not createLogger). The arrow
// indirection keeps the spy resolution lazy.
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn() }),
  generateRequestId: () => 'request-id',
  runWithRequestContext: (_context: unknown, run: () => unknown) => run(),
  logger: {
    error: (...args: unknown[]) => mockLogError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock data
const mockStudentUser = {
  id: 'student-uuid-123',
  email: 'student@test.com',
};

const mockTeacherUser = {
  id: 'teacher-uuid-456',
  email: 'teacher@test.com',
};

const mockSongRequest = {
  id: 'request-uuid-789',
  student_id: 'student-uuid-123',
  title: 'Wonderwall',
  artist: 'Oasis',
  notes: null,
  url: null,
  status: 'pending',
  reviewed_by: null,
  review_notes: null,
  song_id: null,
  created_at: '2026-02-26T00:00:00Z',
  updated_at: '2026-02-26T00:00:00Z',
};

// Mock chain helpers
const mockSingle = jest.fn();
const mockSelectChain = jest.fn();
const mockInsertChain = jest.fn();
const mockOrderChain = jest.fn();
const mockEqChain = jest.fn();

const mockFrom = jest.fn();

// Mock Supabase
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({
    from: mockFrom,
  })),
}));

// Mock getUserWithRolesSSR
const mockGetUserWithRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => {
    const res = await mockGetUserWithRoles();
    if (res && res.user && !res.profileId) {
      res.profileId = res.user.id;
    }
    return res;
  },
}));

// Mock next/cache
jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  formParseOverride = null;
});

describe('submitSongRequest', () => {
  it('should reject unauthenticated users', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: null,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
      isDevelopment: false,
    });

    const result = await submitSongRequest({ title: 'Wonderwall' });
    expect(result.success).toBe(false);
    expect(result.error).toBe('Not authenticated');
  });

  it('should reject non-student users', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockTeacherUser,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });

    const result = await submitSongRequest({ title: 'Wonderwall' });
    expect(result.success).toBe(false);
    expect(result.error).toBe('Only students can submit song requests');
  });

  it('should reject invalid form data', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockStudentUser,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: false,
    });

    const result = await submitSongRequest({ title: '' });
    expect(result.success).toBe(false);
    expect(result.error).toBe('Song title is required');
  });

  it('should submit a valid song request', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockStudentUser,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: false,
    });

    mockSingle.mockResolvedValue({ data: mockSongRequest, error: null });
    mockSelectChain.mockReturnValue({ single: mockSingle });
    mockInsertChain.mockReturnValue({ select: mockSelectChain });
    mockFrom.mockReturnValue({ insert: mockInsertChain });

    const result = await submitSongRequest({
      title: 'Wonderwall',
      artist: 'Oasis',
    });

    expect(result.success).toBe(true);
    expect(result.request).toEqual(mockSongRequest);
    expect(mockFrom).toHaveBeenCalledWith('song_requests');
    expect(mockNotify).toHaveBeenCalledWith(mockSongRequest);
  });

  it('should handle database errors gracefully', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockStudentUser,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: false,
    });

    mockSingle.mockResolvedValue({ data: null, error: { message: 'DB error' } });
    mockSelectChain.mockReturnValue({ single: mockSingle });
    mockInsertChain.mockReturnValue({ select: mockSelectChain });
    mockFrom.mockReturnValue({ insert: mockInsertChain });

    const result = await submitSongRequest({ title: 'Test' });
    expect(result.success).toBe(false);
    expect(result.error).toBe('Failed to submit request');
    expect(mockNotify).not.toHaveBeenCalled();
    expect(mockLogError).toHaveBeenCalledWith('[submitSongRequest] Error:', {
      message: 'DB error',
    });
  });

  it('should block demo/test accounts before any auth or validation work', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockStudentUser,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: true,
    });

    const result = await submitSongRequest({ title: 'Wonderwall' });

    expect(result).toEqual({
      success: false,
      error: 'This action is not available on test accounts',
    });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('should fall back to a generic message when validation reports no issue detail', async () => {
    // Defensive branch: a real ZodError always carries an issue with a message,
    // but the action must not surface `undefined` as the error string.
    mockGetUserWithRoles.mockResolvedValue({
      user: mockStudentUser,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: false,
    });

    formParseOverride = { success: false, error: { issues: [] } };

    const result = await submitSongRequest({ title: 'Wonderwall' });

    expect(result).toEqual({ success: false, error: 'Invalid form data' });
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

describe('getSongRequests', () => {
  it('should reject unauthenticated users', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: null,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
      isDevelopment: false,
    });

    const result = await getSongRequests();
    expect(result.requests).toEqual([]);
    expect(result.error).toBe('Not authenticated');
  });

  it('should load requests for students (filtered to own)', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockStudentUser,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isDevelopment: false,
    });

    mockEqChain.mockResolvedValue({ data: [mockSongRequest], error: null });
    mockOrderChain.mockReturnValue({ eq: mockEqChain });
    mockSelectChain.mockReturnValue({ order: mockOrderChain });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getSongRequests();
    expect(result.requests).toHaveLength(1);
    expect(result.error).toBeUndefined();
  });

  it('should load all requests for teachers', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockTeacherUser,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });

    mockOrderChain.mockResolvedValue({ data: [mockSongRequest], error: null });
    mockSelectChain.mockReturnValue({ order: mockOrderChain });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getSongRequests();
    expect(result.requests).toHaveLength(1);
  });

  it('should filter by status', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockTeacherUser,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });

    mockEqChain.mockResolvedValue({ data: [], error: null });
    mockOrderChain.mockReturnValue({ eq: mockEqChain });
    mockSelectChain.mockReturnValue({ order: mockOrderChain });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getSongRequests('approved');
    expect(result.requests).toEqual([]);
  });

  it('should surface a generic error and log details when the query fails', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockTeacherUser,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });

    const dbError = { message: 'relation does not exist' };
    mockOrderChain.mockResolvedValue({ data: null, error: dbError });
    mockSelectChain.mockReturnValue({ order: mockOrderChain });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getSongRequests();

    expect(result.requests).toEqual([]);
    expect(result.error).toBe('Failed to load requests');
    expect(mockLogError).toHaveBeenCalledWith('[getSongRequests] Error:', dbError);
  });

  it('should return an empty list when the query succeeds with a null payload', async () => {
    mockGetUserWithRoles.mockResolvedValue({
      user: mockTeacherUser,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });

    mockOrderChain.mockResolvedValue({ data: null, error: null });
    mockSelectChain.mockReturnValue({ order: mockOrderChain });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getSongRequests();

    expect(result.requests).toEqual([]);
    expect(result.error).toBeUndefined();
  });
});

describe('review actions (gate and input; database in the .rls suite)', () => {
  const REQUEST_ID = '6f0b5c1e-2d4a-4b8e-9c3f-1a2b3c4d5e6f';
  const asTeacher = (isDevelopment = false) =>
    mockGetUserWithRoles.mockResolvedValue({
      user: mockTeacherUser,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isParent: false,
      isDevelopment,
    });

  it('passes a valid decision to the service with the reviewer and the code', async () => {
    asTeacher();
    mockApprove.mockResolvedValue({ ok: true, code: 'approved' });
    await expect(
      reviewSongRequest(REQUEST_ID, { status: 'approved', reviewNotes: 'ok' })
    ).resolves.toEqual({ ok: true, code: 'approved' });
    expect(mockApprove).toHaveBeenCalledWith(REQUEST_ID, 'ok');
    await reviewSongRequest(REQUEST_ID, { status: 'approved' });
    expect(mockApprove).toHaveBeenLastCalledWith(REQUEST_ID, null);
    expect(mockMove).not.toHaveBeenCalled();
    await reviewSongRequest(REQUEST_ID, { status: 'rejected' });
    expect(mockMove).toHaveBeenLastCalledWith(
      expect.objectContaining({
        from: ['pending'],
        values: { status: 'rejected', review_notes: null, reviewed_by: mockTeacherUser.id },
        code: 'rejected',
      })
    );
  });

  it('sends an undo back to pending, and refuses a bad id', async () => {
    asTeacher();
    mockMove.mockResolvedValue({ ok: true, code: 'undone' });
    await expect(undoSongRequestReview(REQUEST_ID)).resolves.toEqual({ ok: true, code: 'undone' });
    expect(mockMove).toHaveBeenCalledWith(
      expect.objectContaining({ from: ['approved', 'rejected'], code: 'undone' })
    );
    await expect(undoSongRequestReview('x')).resolves.toEqual({ ok: false, code: 'invalidInput' });
    // @ts-expect-error - testing invalid status on purpose
    await expect(reviewSongRequest(REQUEST_ID, { status: 'pending' })).resolves.toEqual({
      ok: false,
      code: 'invalidInput',
    });
  });

  it('maps refusals to codes', async () => {
    mockGetUserWithRoles.mockResolvedValue({ user: null });
    await expect(reviewSongRequest(REQUEST_ID, { status: 'approved' })).resolves.toEqual({
      ok: false,
      code: 'notAuthenticated',
    });
    mockGetUserWithRoles.mockResolvedValue({ user: mockStudentUser, isStudent: true });
    await expect(getPendingSongRequestCount()).resolves.toEqual({ ok: false, code: 'notAllowed' });
    asTeacher(true);
    await expect(undoSongRequestReview(REQUEST_ID)).resolves.toEqual({
      ok: false,
      code: 'demoAccount',
    });
    expect(mockMove).not.toHaveBeenCalled();
  });

  it('returns the pending count for staff', async () => {
    asTeacher();
    mockCount.mockResolvedValue({ ok: true, count: 3 });
    await expect(getPendingSongRequestCount()).resolves.toEqual({ ok: true, count: 3 });
  });
});
