import {
  getStudentProfile,
  getStudentRepertoire,
  getStudentRecentLessons,
  totalPracticeMinutes,
  getStudentPreferences,
  getStudentCompletedLessonCount,
} from '../student-detail-queries';
import { logger } from '@/lib/logger';

const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();
const mockMaybeSingle = jest.fn();
const mockOrder = jest.fn();
const mockLimit = jest.fn();
const mockIs = jest.fn();
// profiles_signed_in: SECURITY DEFINER check for whether this student has ever
// signed in. An empty result means still unclaimed.
const mockRpc = jest.fn();

// Results awaited straight off the builder (queries that end on .order() rather
// than .limit()). The real PostgREST builder is a thenable that resolves
// whenever it is awaited, regardless of which method was called last — mirror
// that here so a query without a trailing .limit() still resolves.
const mockChainResults: { data: unknown; error: unknown }[] = [];

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: jest.fn(() => {
        const chain = {
          select: mockSelect.mockImplementation(() => chain),
          eq: mockEq.mockImplementation(() => chain),
          is: mockIs.mockImplementation(() => chain),
          order: mockOrder.mockImplementation(() => chain),
          limit: mockLimit.mockImplementation(() => chain),
          single: mockSingle.mockImplementation(() => chain),
          maybeSingle: mockMaybeSingle.mockImplementation(() => chain),
          then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
            Promise.resolve(mockChainResults.shift() ?? { data: null, error: null }).then(
              resolve,
              reject
            ),
        };
        return chain;
      }),
      rpc: mockRpc,
    })
  ),
}));

jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

describe('student-detail-queries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainResults.length = 0;
    mockRpc.mockResolvedValue({ data: [], error: null });
  });

  describe('getStudentProfile', () => {
    it('returns student profile', async () => {
      mockSingle.mockResolvedValueOnce({
        data: {
          id: 's1',
          full_name: 'Student Bob',
          email: 'bob@example.com',
          created_at: '2026-07-20T10:00:00Z',
          is_shadow: false,
          invite_email: null,
          phone: '+48 600 100 200',
          instrument: 'Guitar',
          skill_level: 'intermediate',
          avatar_color: '#c08a3e',
          start_date: '2025-09-01',
          student_status: 'archived',
        },
        error: null,
      });

      const profile = await getStudentProfile('s1');
      expect(profile).toEqual({
        id: 's1',
        fullName: 'Student Bob',
        email: 'bob@example.com',
        createdAt: '2026-07-20T10:00:00Z',
        isShadow: false,
        inviteEmail: null,
        hasSignedIn: false,
        phone: '+48 600 100 200',
        instrument: 'Guitar',
        skillLevel: 'intermediate',
        avatarColor: '#c08a3e',
        startDate: '2025-09-01',
        studentStatus: 'archived',
      });
      expect(mockEq).toHaveBeenCalledWith('id', 's1');
    });

    it('hides the internal shadow placeholder address (#3754)', async () => {
      mockSingle.mockResolvedValueOnce({
        data: {
          id: 's2',
          full_name: 'Shadow Kid',
          email: 'shadow_eb908d53-0000-4000-8000-000000000000@placeholder.com',
          created_at: '2026-07-20T10:00:00Z',
          is_shadow: true,
          invite_email: null,
        },
        error: null,
      });
      expect((await getStudentProfile('s2'))?.email).toBeNull();
    });

    it('returns null and logs on error (except PGRST116)', async () => {
      mockSingle.mockResolvedValueOnce({ data: null, error: { message: 'db err', code: 'ERR' } });
      expect(await getStudentProfile('s1')).toBeNull();
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] profile error', {
        error: 'db err',
        code: 'ERR',
      });
    });

    it('returns null silently on PGRST116', async () => {
      mockSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'not found', code: 'PGRST116' },
      });
      expect(await getStudentProfile('s1')).toBeNull();
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('falls back to null/false when every nullable column is null', async () => {
      mockSingle.mockResolvedValueOnce({
        data: {
          id: 's1',
          full_name: null,
          email: null,
          created_at: null,
          is_shadow: null,
          invite_email: null,
          phone: null,
          instrument: null,
          skill_level: null,
          avatar_color: null,
          start_date: null,
        },
        error: null,
      });

      expect(await getStudentProfile('s1')).toEqual({
        id: 's1',
        fullName: null,
        email: null,
        createdAt: null,
        isShadow: false,
        inviteEmail: null,
        hasSignedIn: false,
        phone: null,
        instrument: null,
        skillLevel: null,
        avatarColor: null,
        startDate: null,
        studentStatus: 'active',
      });
    });

    // The RPC is SECURITY DEFINER and admin/teacher-gated, so it can fail for
    // reasons the caller cannot fix. Failing closed to "not signed in" costs
    // only a redundant resend button; throwing would take the whole page down.
    it('falls back to hasSignedIn=false and warns when the signed-in RPC errors', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { id: 's1', full_name: 'Ada', email: 'ada@example.com' },
        error: null,
      });
      mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'permission denied' } });

      const profile = await getStudentProfile('s1');

      expect(profile?.hasSignedIn).toBe(false);
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] signed-in lookup failed', {
        error: 'permission denied',
      });
    });

    // A successful RPC can still resolve data as null; `(signedIn ?? [])` is
    // what keeps that from throwing on .length.
    it('treats a null RPC payload as not signed in', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { id: 's1', full_name: 'Ada', email: 'ada@example.com' },
        error: null,
      });
      mockRpc.mockResolvedValueOnce({ data: null, error: null });

      expect((await getStudentProfile('s1'))?.hasSignedIn).toBe(false);
      expect(logger.warn).not.toHaveBeenCalled();
    });
  });

  describe('getStudentRepertoire', () => {
    it('returns mapped repertoire', async () => {
      mockChainResults.push({
        data: [
          {
            id: 'r1',
            song_id: 'song1',
            current_status: 'started',
            total_practice_minutes: 120,
            last_practiced_at: '2026-07-20T10:00:00Z',
            songs: { title: 'Wonderwall', author: 'Oasis' },
          },
        ],
        error: null,
      });

      const repertoire = await getStudentRepertoire('s1');
      expect(repertoire).toEqual([
        {
          id: 'r1',
          songId: 'song1',
          songTitle: 'Wonderwall',
          songAuthor: 'Oasis',
          status: 'started',
          totalPracticeMinutes: 120,
          lastPracticedAt: '2026-07-20T10:00:00Z',
          addedByStudent: false,
        },
      ]);
      expect(mockOrder).toHaveBeenCalledWith('last_practiced_at', {
        ascending: false,
        nullsFirst: false,
      });
    });

    it('throws a fixed text and logs on error', async () => {
      mockChainResults.push({ data: null, error: { message: 'db err', code: 'ERR' } });
      await expect(getStudentRepertoire('s1')).rejects.toThrow('Failed to load the repertoire');
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] repertoire error', {
        error: 'db err',
        code: 'ERR',
      });
    });

    it('unwraps the embedded song when the join returns an array', async () => {
      mockChainResults.push({
        data: [
          {
            id: 'r1',
            song_id: 'song1',
            current_status: 'started',
            total_practice_minutes: 30,
            last_practiced_at: '2026-07-20T10:00:00Z',
            songs: [{ title: 'Blackbird', author: 'The Beatles' }],
          },
        ],
        error: null,
      });

      expect(await getStudentRepertoire('s1')).toEqual([
        {
          id: 'r1',
          songId: 'song1',
          songTitle: 'Blackbird',
          songAuthor: 'The Beatles',
          status: 'started',
          totalPracticeMinutes: 30,
          lastPracticedAt: '2026-07-20T10:00:00Z',
          addedByStudent: false,
        },
      ]);
    });

    it('falls back for a missing song join and null numeric/date columns', async () => {
      mockChainResults.push({
        data: [
          {
            id: 'r1',
            song_id: 'song1',
            current_status: 'to_learn',
            total_practice_minutes: null,
            last_practiced_at: null,
            songs: null,
          },
          {
            id: 'r2',
            song_id: 'song2',
            current_status: 'to_learn',
            total_practice_minutes: 5,
            last_practiced_at: null,
            songs: { title: null, author: null },
          },
        ],
        error: null,
      });

      expect(await getStudentRepertoire('s1')).toEqual([
        {
          id: 'r1',
          songId: 'song1',
          songTitle: 'Untitled',
          songAuthor: null,
          status: 'to_learn',
          totalPracticeMinutes: 0,
          lastPracticedAt: null,
          addedByStudent: false,
        },
        {
          id: 'r2',
          songId: 'song2',
          songTitle: 'Untitled',
          songAuthor: null,
          status: 'to_learn',
          totalPracticeMinutes: 5,
          lastPracticedAt: null,
          addedByStudent: false,
        },
      ]);
    });

    it('returns empty array when supabase resolves a null payload without error', async () => {
      mockChainResults.push({ data: null, error: null });
      expect(await getStudentRepertoire('s1')).toEqual([]);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('orders by last practice with a created_at tiebreaker and fetches every row', async () => {
      mockChainResults.push({ data: [], error: null });

      await getStudentRepertoire('s1');

      expect(mockOrder).toHaveBeenNthCalledWith(1, 'last_practiced_at', {
        ascending: false,
        nullsFirst: false,
      });
      expect(mockOrder).toHaveBeenNthCalledWith(2, 'created_at', { ascending: false });
      // No limit argument means the caller wants the full repertoire (the
      // detail view's "Show all N songs" expander depends on it).
      expect(mockLimit).not.toHaveBeenCalled();
    });

    it('applies an explicit row cap when a limit is passed', async () => {
      mockLimit.mockResolvedValueOnce({ data: [], error: null });

      expect(await getStudentRepertoire('s1', 5)).toEqual([]);
      expect(mockLimit).toHaveBeenCalledWith(5);
    });
  });

  describe('getStudentRecentLessons', () => {
    it('returns mapped recent lessons', async () => {
      mockLimit.mockResolvedValueOnce({
        data: [
          {
            id: 'l1',
            scheduled_at: '2026-07-20T10:00:00Z',
            status: 'scheduled',
            title: 'Lesson 1',
            notes: 'Work on the F barre',
          },
        ],
        error: null,
      });

      const lessons = await getStudentRecentLessons('s1');
      expect(lessons).toEqual([
        {
          id: 'l1',
          scheduledAt: '2026-07-20T10:00:00Z',
          status: 'scheduled',
          title: 'Lesson 1',
          notes: 'Work on the F barre',
        },
      ]);
      expect(mockIs).toHaveBeenCalledWith('deleted_at', null);
      expect(mockOrder).toHaveBeenCalledWith('scheduled_at', { ascending: false });
    });

    it('throws a fixed text and logs on error', async () => {
      mockLimit.mockResolvedValueOnce({ data: null, error: { message: 'db err', code: 'ERR' } });
      await expect(getStudentRecentLessons('s1')).rejects.toThrow('Failed to load recent lessons');
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] lessons error', {
        error: 'db err',
        code: 'ERR',
      });
    });

    it('falls back to a null title when the lesson is untitled', async () => {
      mockLimit.mockResolvedValueOnce({
        data: [
          { id: 'l1', scheduled_at: '2026-07-20T10:00:00Z', status: 'scheduled', title: null },
        ],
        error: null,
      });

      expect(await getStudentRecentLessons('s1')).toEqual([
        {
          id: 'l1',
          scheduledAt: '2026-07-20T10:00:00Z',
          status: 'scheduled',
          title: null,
          notes: null,
        },
      ]);
    });

    it('returns empty array when supabase resolves a null payload without error', async () => {
      mockLimit.mockResolvedValueOnce({ data: null, error: null });
      expect(await getStudentRecentLessons('s1')).toEqual([]);
      expect(logger.warn).not.toHaveBeenCalled();
    });
  });

  describe('getStudentCompletedLessonCount', () => {
    it("counts the student's completed, non-deleted lessons", async () => {
      mockChainResults.push({ count: 9, error: null } as never);
      expect(await getStudentCompletedLessonCount('s1')).toBe(9);
      expect(mockSelect).toHaveBeenCalledWith('id', { count: 'exact', head: true });
      expect(mockEq).toHaveBeenCalledWith('student_id', 's1');
      expect(mockEq).toHaveBeenCalledWith('status', 'COMPLETED');
      expect(mockIs).toHaveBeenCalledWith('deleted_at', null);
    });

    it('returns 0 and warns on error', async () => {
      mockChainResults.push({ data: null, error: { message: 'db err' } });
      expect(await getStudentCompletedLessonCount('s1')).toBe(0);
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] completed count error', {
        error: 'db err',
      });
    });

    it('returns 0 when the count is null', async () => {
      mockChainResults.push({ data: null, error: null });
      expect(await getStudentCompletedLessonCount('s1')).toBe(0);
    });
  });

  describe('totalPracticeMinutes', () => {
    it('sums practice minutes', () => {
      const rows = [
        {
          id: '1',
          songId: '1',
          songTitle: '',
          songAuthor: '',
          status: '',
          lastPracticedAt: '',
          totalPracticeMinutes: 10,
        },
        {
          id: '2',
          songId: '2',
          songTitle: '',
          songAuthor: '',
          status: '',
          lastPracticedAt: '',
          totalPracticeMinutes: 20,
        },
      ];
      expect(totalPracticeMinutes(rows)).toBe(30);
    });
  });

  describe('getStudentPreferences', () => {
    // Two sequential maybeSingle calls: profiles (skill_level) then
    // user_preferences (goals, learning_style) — 20260727120000.
    it('returns mapped preferences with skill level sourced from profiles', async () => {
      mockMaybeSingle
        .mockResolvedValueOnce({ data: { skill_level: 'beginner' }, error: null })
        .mockResolvedValueOnce({
          data: {
            goals: ['play songs'],
            learning_style: ['visual'],
            instrument_preference: ['acoustic'],
          },
          error: null,
        });

      const prefs = await getStudentPreferences('s1');
      expect(prefs).toEqual({
        skillLevel: 'beginner',
        goals: ['play songs'],
        learningStyle: ['visual'],
        guitars: ['acoustic'],
      });
      expect(mockEq).toHaveBeenCalledWith('id', 's1');
      expect(mockEq).toHaveBeenCalledWith('profile_id', 's1');
    });

    it('falls back to empty arrays when goals and learning_style are null', async () => {
      mockMaybeSingle
        .mockResolvedValueOnce({ data: { skill_level: 'beginner' }, error: null })
        .mockResolvedValueOnce({ data: { goals: null, learning_style: null }, error: null });

      expect(await getStudentPreferences('s1')).toEqual({
        skillLevel: 'beginner',
        goals: [],
        learningStyle: [],
        guitars: [],
      });
    });

    it('returns intake-set skill level even without an onboarding row', async () => {
      mockMaybeSingle
        .mockResolvedValueOnce({ data: { skill_level: 'advanced' }, error: null })
        .mockResolvedValueOnce({ data: null, error: null });

      expect(await getStudentPreferences('s1')).toEqual({
        skillLevel: 'advanced',
        goals: [],
        learningStyle: [],
        guitars: [],
      });
    });

    it('returns an empty skill level when onboarding answers exist but intake did not set one', async () => {
      mockMaybeSingle
        .mockResolvedValueOnce({ data: { skill_level: null }, error: null })
        .mockResolvedValueOnce({
          data: { goals: ['write riffs'], learning_style: ['audio'] },
          error: null,
        });

      expect(await getStudentPreferences('s1')).toEqual({
        skillLevel: '',
        goals: ['write riffs'],
        learningStyle: ['audio'],
        // Onboarded before the question existed — absent, not empty-by-choice.
        guitars: [],
      });
    });

    it('returns null when neither source has data', async () => {
      mockMaybeSingle
        .mockResolvedValueOnce({ data: { skill_level: null }, error: null })
        .mockResolvedValueOnce({ data: null, error: null });
      expect(await getStudentPreferences('s1')).toBeNull();
    });

    it('returns null and logs on profiles error', async () => {
      mockMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'db err', code: 'ERR' },
      });
      expect(await getStudentPreferences('s1')).toBeNull();
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] preferences error', {
        error: 'db err',
        code: 'ERR',
      });
    });

    it('returns null and logs on user_preferences error', async () => {
      mockMaybeSingle
        .mockResolvedValueOnce({ data: { skill_level: 'beginner' }, error: null })
        .mockResolvedValueOnce({ data: null, error: { message: 'db err', code: 'ERR' } });
      expect(await getStudentPreferences('s1')).toBeNull();
      expect(logger.warn).toHaveBeenCalledWith('[student-detail-queries] preferences error', {
        error: 'db err',
        code: 'ERR',
      });
    });
  });
});
