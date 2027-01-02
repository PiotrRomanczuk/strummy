/**
 * createLessonHandler: refusals before the lesson is written. A body without a
 * student, a teacher or a time is a 400. When `student_email` cannot be resolved,
 * a failure on our side (lookup, new profile, its link) is a 500 with fixed text;
 * a refusal caused by the input keeps its own status.
 */
jest.mock('@/app/actions/lesson-edit.helpers', () => ({ resolveStudent: jest.fn() }));
jest.mock('../utils', () => ({ addSongsToLesson: jest.fn(), insertLessonRecord: jest.fn() }));
jest.mock('@/lib/services/calendar-lesson-sync', () => ({ syncLessonCreation: jest.fn() }));
jest.mock('@/lib/access/teacher-student-check', () => ({ mayTeachStudentAs: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

import { resolveStudent } from '@/app/actions/lesson-edit.helpers';
import { insertLessonRecord } from '../utils';
import { createLessonHandler } from './create';
import type { SupabaseClient, UserProfile } from './types';

const TEACHER_ID = '00000000-0000-4000-a000-000000000001';
const teacher: UserProfile = { isAdmin: false, isTeacher: true, isStudent: false };
const body = {
  teacher_id: TEACHER_ID,
  student_email: 'new-student@example.com',
  scheduled_at: '2030-06-01T10:00:00.000Z',
};
const supabase = {} as unknown as SupabaseClient;

const createWith = (resolved: object) => {
  (resolveStudent as jest.Mock).mockResolvedValue(resolved);
  return createLessonHandler(supabase, TEACHER_ID, teacher, { ...body });
};

beforeEach(() => jest.clearAllMocks());

describe('createLessonHandler — what a lesson needs', () => {
  const complete = {
    teacher_id: TEACHER_ID,
    student_id: '00000000-0000-4000-a000-000000000002',
    scheduled_at: '2030-06-01T10:00:00.000Z',
  };

  it.each([
    ['student_id', /student/i],
    ['teacher_id', /teacher/i],
    ['scheduled_at', /scheduled/i],
  ])('answers 400 when %s is empty (and names it) or left out', async (field, named) => {
    const create = (body: object) => createLessonHandler(supabase, TEACHER_ID, teacher, body);
    const empty = await create({ ...complete, [field]: '' });
    expect(empty).toEqual({ status: 400, error: expect.stringMatching(named) });
    const leftOut = await create({ ...complete, [field]: undefined });
    expect(leftOut).toEqual({ status: 400, error: expect.stringMatching(/^Validation error/) });
    expect(insertLessonRecord).not.toHaveBeenCalled();
  });
});

describe('createLessonHandler — student by e-mail', () => {
  it('answers 500 with fixed text when the new student could not be created or linked', async () => {
    const result = await createWith({
      ok: false,
      error: 'Could not create student',
      serverError: true,
    });
    expect(result).toEqual({ status: 500, error: 'Failed to create the student' });
    expect(insertLessonRecord).not.toHaveBeenCalled();
  });

  it('keeps 409 for an address that belongs to a non-student', async () => {
    const result = await createWith({ ok: false, error: 'not a student', ambiguous: true });
    expect(result).toEqual({ status: 409, error: 'not a student' });
  });

  it('keeps 400 for a missing address', async () => {
    const result = await createWith({ ok: false, error: 'Select a student or enter an email' });
    expect(result).toEqual({ status: 400, error: 'Select a student or enter an email' });
  });
});
