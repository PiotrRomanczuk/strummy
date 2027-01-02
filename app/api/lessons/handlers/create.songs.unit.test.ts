/**
 * createLessonHandler: songs that could not be saved are a warning on the
 * created lesson, not a failure (a retry would make a second lesson).
 */
jest.mock('@/app/actions/lesson-edit.helpers', () => ({ resolveStudent: jest.fn() }));
jest.mock('@/lib/services/calendar-lesson-sync', () => ({
  syncLessonCreation: jest.fn(async () => ({ failed: false })),
}));
jest.mock('@/lib/access/teacher-student-check', () => ({
  mayTeachStudentAs: jest.fn(async () => true),
}));
jest.mock('@/lib/logger', () => {
  const log = { error: jest.fn(), warn: jest.fn(), info: jest.fn() };
  return { logger: log, createLogger: () => log };
});

import { syncLessonCreation } from '@/lib/services/calendar-lesson-sync';
import { createLessonHandler } from './create';
import type { SupabaseClient, UserProfile } from './types';

const admin: UserProfile = { isAdmin: true, isTeacher: true, isStudent: false };
const lesson = { id: 'l1' };

/** Writes the lesson; `lesson_songs` refuses when `songsError` is set. */
function client(songsError: { code: string } | null) {
  const done = async (data: unknown) => ({ data, error: null });
  const from = (table: string) => {
    if (table === 'lesson_songs') return { insert: async () => ({ error: songsError }) };
    if (table === 'student_repertoire') {
      return { upsert: () => done(null), select: () => ({ eq: () => ({ in: () => done([]) }) }) };
    }
    return {
      insert: () => ({ select: () => ({ single: () => done(lesson) }) }),
      select: () => ({
        eq: () => ({ single: () => done({ id: 's1', is_student: true, student_id: 's1' }) }),
      }),
    };
  };
  return { from } as unknown as SupabaseClient;
}

const create = (songsError: { code: string } | null) =>
  createLessonHandler(client(songsError), 'p1', admin, {
    student_id: '00000000-0000-4000-a000-000000000001',
    teacher_id: '00000000-0000-4000-a000-000000000002',
    scheduled_at: '2030-06-01T10:00:00.000Z',
    song_ids: ['00000000-0000-4000-a000-000000000009'],
  });

describe('createLessonHandler — what was not saved', () => {
  it('answers 201 with a warning when the songs were not saved', async () => {
    const result = await create({ code: '23503' });
    expect(result).toEqual({ status: 201, lesson: { id: 'l1', warnings: ['songs_not_saved'] } });
  });

  it('answers 201 without one when they were', async () => {
    await expect(create(null)).resolves.toEqual({ status: 201, lesson });
  });

  it('warns when Google Calendar could not be updated', async () => {
    (syncLessonCreation as jest.Mock).mockResolvedValueOnce({ failed: true });
    await expect(create(null)).resolves.toEqual({
      status: 201,
      lesson: { id: 'l1', warnings: ['calendar_not_updated'] },
    });
  });
});
