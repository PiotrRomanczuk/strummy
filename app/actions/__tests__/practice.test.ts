/**
 * Practice Session Server Actions Tests
 *
 * Tests for logPracticeSession and getStudentRepertoireSongs
 */

import { logPracticeSession, getStudentRepertoireSongs } from '../practice';
import { practiceFailure } from '@/lib/services/practice-errors';

// Mock getUserWithRolesSSR. profileId is deliberately distinct from
// mockUser.id below — profiles.id is an independent PK, never auth.uid()
// (a claimed shadow student's profile.id ≠ profile.user_id), so a test
// using the same value for both would pass even if the code under test
// regressed to using the auth id.
// The action gate (lib/auth/action-auth.ts) reads the session from here too.
const mockUser = { id: 'student-uuid-123', email: 'student@test.com' };
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn(() =>
    Promise.resolve({ user: mockUser, isDevelopment: false, profileId: 'profile-uuid-456' })
  ),
}));

// Mock chain helpers
const mockGetUser = jest.fn();
const mockSingle = jest.fn();
const mockSelectChain = jest.fn();
const mockInsertChain = jest.fn();
const mockEqChain = jest.fn();
const mockOrderChain = jest.fn();
const mockFrom = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  })),
}));

// Mock next/cache
jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser.mockResolvedValue({
    data: { user: mockUser },
    error: null,
  });
});

describe('logPracticeSession', () => {
  it('should return error when not authenticated', async () => {
    const { getUserWithRolesSSR } = jest.requireMock('@/lib/getUserWithRolesSSR');
    getUserWithRolesSSR.mockResolvedValueOnce({ user: null, isDevelopment: false, profileId: '' });

    const result = await logPracticeSession({ duration_minutes: 15 });
    expect(result).toEqual(practiceFailure('unauthorized'));
  });

  it('should return error when the caller has no resolved profile', async () => {
    // Regression guard for the bug this suite used to encode: a user can be
    // authenticated (auth.getUser succeeds) while profileId is still empty,
    // e.g. a race before the profile row is visible. That must not fall
    // through to inserting with the wrong id space.
    const { getUserWithRolesSSR } = jest.requireMock('@/lib/getUserWithRolesSSR');
    getUserWithRolesSSR.mockResolvedValueOnce({
      user: mockUser,
      isDevelopment: false,
      profileId: '',
    });

    const result = await logPracticeSession({ duration_minutes: 15 });
    expect(result).toEqual(practiceFailure('unauthorized'));
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('should reject invalid duration (too low)', async () => {
    const result = await logPracticeSession({ duration_minutes: 0 });
    expect('error' in result).toBe(true);
  });

  it('should reject invalid duration (too high)', async () => {
    const result = await logPracticeSession({ duration_minutes: 481 });
    expect('error' in result).toBe(true);
  });

  it('should reject non-integer duration', async () => {
    const result = await logPracticeSession({ duration_minutes: 15.5 });
    expect('error' in result).toBe(true);
  });

  it('should reject notes exceeding 500 characters', async () => {
    const result = await logPracticeSession({
      duration_minutes: 15,
      notes: 'x'.repeat(501),
    });
    expect(result).toEqual(
      practiceFailure('invalid_input', 'Notatka może mieć najwyżej 500 znaków')
    );
  });

  it('should insert a practice session successfully', async () => {
    mockSingle.mockResolvedValue({
      data: { id: 'session-uuid-123' },
      error: null,
    });
    mockSelectChain.mockReturnValue({ single: mockSingle });
    mockInsertChain.mockReturnValue({ select: mockSelectChain });
    mockFrom.mockReturnValue({ insert: mockInsertChain });

    const result = await logPracticeSession({ duration_minutes: 30 });

    expect(result).toEqual({
      success: true,
      sessionId: 'session-uuid-123',
    });
    expect(mockFrom).toHaveBeenCalledWith('practice_sessions');
    expect(mockInsertChain).toHaveBeenCalledWith({
      student_id: 'profile-uuid-456',
      song_id: null,
      duration_minutes: 30,
      bpm_practiced: null,
      notes: null,
    });
  });

  it('should pass song_id when provided', async () => {
    mockSingle.mockResolvedValue({
      data: { id: 'session-uuid-456' },
      error: null,
    });
    mockSelectChain.mockReturnValue({ single: mockSingle });
    mockInsertChain.mockReturnValue({ select: mockSelectChain });
    mockFrom.mockReturnValue({ insert: mockInsertChain });

    const songId = '550e8400-e29b-41d4-a716-446655440000';
    const result = await logPracticeSession({
      duration_minutes: 20,
      song_id: songId,
      notes: 'Worked on chorus',
    });

    expect(result).toEqual({
      success: true,
      sessionId: 'session-uuid-456',
    });
    expect(mockInsertChain).toHaveBeenCalledWith({
      student_id: 'profile-uuid-456',
      song_id: songId,
      duration_minutes: 20,
      bpm_practiced: null,
      notes: 'Worked on chorus',
    });
  });

  it('should handle database errors gracefully', async () => {
    mockSingle.mockResolvedValue({
      data: null,
      error: { message: 'DB error' },
    });
    mockSelectChain.mockReturnValue({ single: mockSingle });
    mockInsertChain.mockReturnValue({ select: mockSelectChain });
    mockFrom.mockReturnValue({ insert: mockInsertChain });

    const result = await logPracticeSession({ duration_minutes: 15 });
    expect(result).toEqual(practiceFailure('save_failed'));
  });

  it('should block test account mutations', async () => {
    const { getUserWithRolesSSR } = jest.requireMock('@/lib/getUserWithRolesSSR');
    getUserWithRolesSSR.mockResolvedValueOnce({
      user: mockUser,
      isDevelopment: true,
      profileId: 'profile-uuid-456',
    });

    const result = await logPracticeSession({ duration_minutes: 15 });
    expect(result).toEqual(practiceFailure('demo_blocked'));
    expect(mockFrom).not.toHaveBeenCalled();
  });
});

describe('getStudentRepertoireSongs', () => {
  it('should return error when not authenticated', async () => {
    const { getUserWithRolesSSR } = jest.requireMock('@/lib/getUserWithRolesSSR');
    getUserWithRolesSSR.mockResolvedValueOnce({ isDevelopment: false, profileId: '' });

    const result = await getStudentRepertoireSongs();
    expect(result).toEqual(practiceFailure('unauthorized'));
  });

  it('should return repertoire songs for authenticated student', async () => {
    const mockData = [
      {
        id: 'rep-1',
        song_id: 'song-1',
        song: { id: 'song-1', title: 'Wonderwall', author: 'Oasis' },
      },
      {
        id: 'rep-2',
        song_id: 'song-2',
        song: { id: 'song-2', title: 'Blackbird', author: 'The Beatles' },
      },
    ];

    mockOrderChain.mockResolvedValue({ data: mockData, error: null });
    mockEqChain.mockReturnValue({ order: mockOrderChain });
    const mockEq2 = jest.fn().mockReturnValue({ eq: mockEqChain });
    mockSelectChain.mockReturnValue({ eq: mockEq2 });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getStudentRepertoireSongs();
    expect('songs' in result).toBe(true);
    if ('songs' in result) {
      expect(result.songs).toHaveLength(2);
      expect(result.songs[0]).toEqual({
        songId: 'song-1',
        title: 'Wonderwall',
        author: 'Oasis',
      });
    }
  });

  it('should handle database errors', async () => {
    mockOrderChain.mockResolvedValue({
      data: null,
      error: { message: 'DB error' },
    });
    mockEqChain.mockReturnValue({ order: mockOrderChain });
    const mockEq2 = jest.fn().mockReturnValue({ eq: mockEqChain });
    mockSelectChain.mockReturnValue({ eq: mockEq2 });
    mockFrom.mockReturnValue({ select: mockSelectChain });

    const result = await getStudentRepertoireSongs();
    expect(result).toEqual(practiceFailure('load_failed'));
  });
});
