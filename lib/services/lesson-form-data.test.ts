/**
 * lesson-form-data: empty columns and failed reads. What each person gets is
 * proved on the real database in lesson-form-data.rls.test.ts.
 */
import { logger } from '@/lib/logger';

import { getLessonForEdit, getSongOptions, getStudentOptions } from './lesson-form-data';

type Answer = { data: unknown; error: { code?: string; message: string } | null };

/** One answer per table; every filter and order is accepted. */
const mockAnswers: Record<string, Answer> = {};
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        is: () => query,
        order: () => query,
        single: () => query,
        then: (resolve: (answer: Answer) => void) => resolve(mockAnswers[table]),
      };
      return query;
    },
  }),
}));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));

const ok = (data: unknown): Answer => ({ data, error: null });
const failed: Answer = { data: null, error: { code: 'XX000', message: 'db error' } };
const emptyStudent = {
  id: 's1',
  name: null,
  email: null,
  color: null,
  level: null,
  slot: { day: null, time: null, minutes: null },
};

describe('lesson-form-data', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAnswers.teacher_students = ok([{ student_id: 's1' }]);
    mockAnswers.profiles = ok([{ id: 's1', full_name: null, email: null }]);
    mockAnswers.songs = ok([{ id: 'song1', title: 'Untitled riff', author: null }]);
  });

  it.each([
    ['an admin', true],
    ['a teacher', false],
  ])('gives %s a student with nothing filled in as nulls', async (_who, isAdmin) => {
    expect(await getStudentOptions('p1', isAdmin)).toEqual([emptyStudent]);
  });

  it('keeps the e-mail of a student without a name, and the name stays empty', async () => {
    const email = 'bob@example.com';
    mockAnswers.profiles = ok([{ id: 's1', full_name: null, email }]);
    expect(await getStudentOptions('p1', false)).toEqual([{ ...emptyStudent, email }]);
  });

  it.each([
    ['an admin', true],
    ['a teacher', false],
  ])(
    'known fault: a failed read of the profiles is an empty list for %s (only logged)',
    async (_who, isAdmin) => {
      mockAnswers.profiles = failed;
      expect(await getStudentOptions('p1', isAdmin)).toEqual([]);
      expect(logger.warn).toHaveBeenCalledWith(expect.any(String), { error: 'db error' });
    }
  );

  it.each([
    ['an admin', true],
    ['a teacher', false],
  ])('gives %s no students, and logs nothing, when the answer is empty', async (_who, isAdmin) => {
    for (const empty of [[], null]) {
      mockAnswers.profiles = ok(empty);
      expect(await getStudentOptions('p1', isAdmin)).toEqual([]);
    }
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it.each([
    ['has no students', ok([])],
    ['has students that cannot be read', failed],
  ])('never falls back to other profiles when the teacher %s', async (_what, pairs) => {
    mockAnswers.teacher_students = pairs;
    expect(await getStudentOptions('p1', false)).toEqual([]);
  });

  it('gives a song with only a title as nulls', async () => {
    expect(await getSongOptions()).toEqual([
      {
        id: 'song1',
        title: 'Untitled riff',
        author: null,
        level: null,
        musicalKey: null,
        category: null,
      },
    ]);
  });

  it('known fault: a failed read of the songs is an empty list (only logged)', async () => {
    mockAnswers.songs = failed;
    expect(await getSongOptions()).toEqual([]);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    mockAnswers.songs = ok(null);
    expect(await getSongOptions()).toEqual([]);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('gives a lesson with nothing filled in as nulls and no songs', async () => {
    const people = { student_id: 's1', teacher_id: 't1' };
    const lesson = { id: 'L1', ...people, scheduled_at: '2026-07-20T10:00:00Z' };
    mockAnswers.lessons = ok({ ...lesson, status: 'SCHEDULED', lesson_songs: null });
    expect(await getLessonForEdit('L1')).toEqual({
      id: 'L1',
      studentId: 's1',
      teacherId: 't1',
      title: null,
      notes: null,
      scheduledAt: '2026-07-20T10:00:00Z',
      status: 'SCHEDULED',
      durationMinutes: null,
      format: null,
      songIds: [],
    });
  });

  it('logs a lesson that cannot be read, not one that does not exist', async () => {
    mockAnswers.lessons = { data: null, error: { code: 'PGRST116', message: 'no rows' } };
    expect(await getLessonForEdit('L1')).toBeNull();
    expect(logger.warn).not.toHaveBeenCalled();
    mockAnswers.lessons = failed;
    expect(await getLessonForEdit('L1')).toBeNull();
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});
