/**
 * The lessons list and the calendar grid: how an answer of the database becomes
 * a row, and what happens when it fails. Which lessons are listed, their order
 * and the counts: lessons-queries.rls.test.ts. Labels and colours:
 * lessons-queries.status.unit.test.ts.
 *
 * @see lib/services/lessons-queries.ts
 */
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { fakeSupabase, type QueryResult } from '@/lib/testing/query-chain-mock';
import {
  getLessonsBreakdown,
  getLessonsInRange,
  getRecentLessons,
  type LessonViewer,
} from '../lessons-queries';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const TEACHER: LessonViewer = { isAdmin: false, isTeacher: true, isStudent: false };
const FAILED = { data: null, error: { message: 'boom', code: '42P01' } };

/** What the database answers to the queries on `lessons`, in their order. */
const answer = (...results: QueryResult[]) => {
  const { client, calls } = fakeSupabase({ lessons: results });
  jest.mocked(createClient).mockResolvedValue(client as never);
  return calls;
};

beforeEach(() => jest.clearAllMocks());

describe.each([
  ['getRecentLessons', () => getRecentLessons('t1', TEACHER), 'recent lessons error'],
  [
    'getLessonsInRange',
    () => getLessonsInRange('t1', TEACHER, '2026-07-01T00:00:00Z', '2026-08-01T00:00:00Z'),
    'lessons in range error',
  ],
])('%s', (_name, read, warning) => {
  const LESSON = {
    id: 'l1',
    lesson_teacher_number: 7,
    scheduled_at: '2026-07-20T10:00:00Z',
    status: 'SCHEDULED',
    title: 'Intro lesson',
    notes: 'Work on the F barre',
    duration_minutes: 45,
    teacher_id: 't1',
    student_id: 's1',
    lesson_songs: [{ status: 'started' }, { status: null }, {}],
  };
  const EMMA = {
    full_name: 'Emma',
    email: 'emma@example.com',
    skill_level: 'beginner',
    avatar_color: '#c08a3e',
  };
  const SARAH = { full_name: 'Sarah', email: 'sarah@example.com', avatar_color: '#2f4858' };
  const ROW = {
    id: 'l1',
    lessonNumber: 7,
    scheduledAt: '2026-07-20T10:00:00Z',
    status: 'SCHEDULED',
    title: 'Intro lesson',
    notes: 'Work on the F barre',
    durationMinutes: 45,
    teacherId: 't1',
    studentId: 's1',
    studentName: 'Emma',
    studentEmail: 'emma@example.com',
    studentLevel: 'beginner',
    studentColor: '#c08a3e',
    teacherName: 'Sarah',
    teacherEmail: 'sarah@example.com',
    teacherColor: '#2f4858',
    songCount: 3,
    // A song without a stage is one to learn.
    songStatuses: ['started', 'to_learn', 'to_learn'],
  };

  it('maps a lesson, whether the people on it come as an object or as a list', async () => {
    answer({
      data: [
        { ...LESSON, student: EMMA, teacher: SARAH },
        { ...LESSON, student: [EMMA], teacher: [SARAH] },
      ],
    });
    expect(await read()).toEqual([ROW, ROW]);
  });

  it('maps what is missing to null, number 0 and no songs', async () => {
    const { id, scheduled_at, status, teacher_id, student_id } = LESSON;
    const bare = { id, scheduled_at, status, teacher_id, student_id };
    answer({
      data: [
        bare,
        { ...bare, student: null, teacher: null, lesson_songs: null },
        { ...bare, student: [], teacher: [], lesson_songs: [] },
      ],
    });
    const mapped = {
      id: 'l1',
      lessonNumber: 0,
      scheduledAt: '2026-07-20T10:00:00Z',
      status: 'SCHEDULED',
      title: null,
      notes: null,
      durationMinutes: null,
      teacherId: 't1',
      studentId: 's1',
      studentName: null,
      studentEmail: null,
      studentLevel: null,
      studentColor: null,
      teacherName: null,
      teacherEmail: null,
      teacherColor: null,
      songCount: 0,
      songStatuses: [],
    };
    expect(await read()).toEqual([mapped, mapped, mapped]);
  });

  it('throws a fixed text when the query fails, and logs the reason', async () => {
    answer(FAILED);
    await expect(read()).rejects.toThrow(new Error('Failed to load lessons'));
    expect(jest.mocked(logger.warn).mock.calls).toEqual([
      [`[lessons-queries] ${warning}`, { error: 'boom', code: '42P01' }],
    ]);
  });

  it('is empty for an answer without rows, and logs nothing', async () => {
    answer({ data: null });
    expect(await read()).toEqual([]);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

// The calendar gives no limit, and nothing on it says that a month was cut short.
it('getLessonsInRange reads up to 500 lessons when no limit is given', async () => {
  const calls = answer({ data: [] });
  await getLessonsInRange('t1', TEACHER, '2026-07-01T00:00:00Z', '2026-08-01T00:00:00Z');
  expect(calls('lessons', 'limit')).toEqual([[500]]);
});

describe('getLessonsBreakdown', () => {
  // The numbers are right without `head` too, but each count then brings up to 1000 rows.
  it('asks for one count per status and no rows', async () => {
    const calls = answer({ count: 1 });
    expect((await getLessonsBreakdown('t1', TEACHER)).total).toBe(4);
    expect(calls('lessons', 'select')).toEqual(
      Array(4).fill(['id', { count: 'exact', head: true }])
    );
  });

  it('is empty when the database gives no count', async () => {
    answer({ count: null });
    expect(await getLessonsBreakdown('t1', TEACHER)).toEqual({ total: 0, byStatus: {} });
  });

  it('throws when one of the counts fails, instead of counting it as zero', async () => {
    answer({ count: 5 }, { count: 5 }, FAILED, { count: 5 });
    await expect(getLessonsBreakdown('t1', TEACHER)).rejects.toThrow(
      new Error('Failed to count lessons')
    );
    expect(jest.mocked(logger.warn).mock.calls).toEqual([
      ['[lessons-queries] breakdown error', { error: 'boom', code: '42P01' }],
    ]);
  });
});
