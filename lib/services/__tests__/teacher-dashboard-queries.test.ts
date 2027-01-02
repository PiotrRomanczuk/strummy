/**
 * The teacher's plan of the day: the shapes a lesson can arrive in, and a failed
 * query. Whose lessons and which day: teacher-dashboard-queries.rls.test.ts.
 *
 * @see lib/services/teacher-dashboard-queries.ts
 */
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { fakeSupabase, type QueryResult } from '@/lib/testing/query-chain-mock';
import { getTeacherDayLessons } from '../teacher-dashboard-queries';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const answer = (result: QueryResult) =>
  jest.mocked(createClient).mockResolvedValue(fakeSupabase({ lessons: [result] }).client as never);
const read = () => getTeacherDayLessons('t1', new Date('2026-07-20T12:00:00Z'));

describe('getTeacherDayLessons', () => {
  beforeEach(() => jest.clearAllMocks());

  const BARE = { id: 'l1', scheduled_at: '2026-07-20T14:00:00Z', status: 'SCHEDULED', title: null };
  const BARE_LESSON = {
    id: 'l1',
    scheduledAt: '2026-07-20T14:00:00Z',
    status: 'SCHEDULED',
    title: null,
    studentId: '',
    studentName: null,
    studentEmail: null,
    studentLevel: null,
    studentColor: null,
    durationMinutes: null,
    songs: [],
  };

  it('maps a student and a song that come as an object or as a list', async () => {
    const student = { id: 's1', full_name: null, email: null };
    const song = { title: 'Blackbird', key: null };
    answer({
      data: [
        { ...BARE, student, lesson_songs: [{ song_id: 'song1', songs: song }] },
        { ...BARE, student: [student], lesson_songs: [{ song_id: 'song1', songs: [song] }] },
      ],
    });
    const lesson = {
      ...BARE_LESSON,
      studentId: 's1',
      songs: [{ songId: 'song1', title: 'Blackbird', songKey: null }],
    };
    expect(await read()).toEqual([lesson, lesson]);
  });

  it('keeps a lesson whose student or song cannot be read', async () => {
    answer({
      data: [
        { ...BARE, student: null, lesson_songs: null },
        { ...BARE, student: [], lesson_songs: [{ song_id: 'song1', songs: null }] },
      ],
    });
    expect(await read()).toEqual([BARE_LESSON, BARE_LESSON]);
  });

  it('is empty and logs the reason when the query fails', async () => {
    answer({ data: null, error: { message: 'boom', code: '57014' } });
    expect(await read()).toEqual([]);
    expect(jest.mocked(logger.warn).mock.calls).toEqual([
      ['[teacher-dashboard-queries] day lessons error', { error: 'boom', code: '57014' }],
    ]);
  });

  it('is empty for an answer without rows, and logs nothing', async () => {
    answer({ data: null });
    expect(await read()).toEqual([]);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});
