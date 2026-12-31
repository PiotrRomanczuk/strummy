/** updateLessonHandler: a lesson's songs that could not be saved are a 500. */
jest.mock('../utils', () => ({
  handleLessonSongsUpdate: jest.fn(),
  prepareLessonForDb: jest.fn((data: object) => ({ ...data })),
}));
jest.mock('@/lib/services/calendar-lesson-sync', () => ({ syncLessonUpdate: jest.fn() }));
jest.mock('@/lib/access/lesson-access', () => ({ lessonEditableBy: jest.fn(async () => true) }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

import { syncLessonUpdate } from '@/lib/services/calendar-lesson-sync';
import { handleLessonSongsUpdate } from '../utils';
import { updateLessonHandler } from './update';
import type { SupabaseClient, UserProfile } from './types';

const teacher: UserProfile = { isAdmin: false, isTeacher: true, isStudent: false };
const lesson = { id: 'l1' };
const single = async () => ({ data: lesson, error: null });
const supabase = {
  from: () => ({
    select: () => ({ eq: () => ({ single }) }),
    update: () => ({ eq: () => ({ select: () => ({ single }) }) }),
  }),
} as unknown as SupabaseClient;
jest.mock('@/lib/services/calendar-lesson-lookups', () => ({
  lessonStatusBefore: jest.fn(async () => 'CANCELLED'),
}));

const update = () =>
  updateLessonHandler(supabase, { id: 'u1' }, teacher, 'l1', {
    song_ids: ['00000000-0000-4000-a000-000000000009'],
  });

describe('updateLessonHandler — songs', () => {
  it('answers 500 with fixed text when the songs were not saved', async () => {
    (handleLessonSongsUpdate as jest.Mock).mockResolvedValue({
      error: 'Could not save the songs of the lesson',
    });
    await expect(update()).resolves.toEqual({
      status: 500,
      error: 'Could not save the songs of the lesson',
    });
  });

  it('answers 200 when they were', async () => {
    (handleLessonSongsUpdate as jest.Mock).mockResolvedValue({});
    await expect(update()).resolves.toEqual({ status: 200, lesson });
  });
});

describe('updateLessonHandler — calendar', () => {
  it('sends a change of status alone to the calendar, with the status before it', async () => {
    (handleLessonSongsUpdate as jest.Mock).mockResolvedValue({});

    await updateLessonHandler(supabase, { id: 'u1' }, teacher, 'l1', { status: 'SCHEDULED' });

    expect(syncLessonUpdate).toHaveBeenCalledWith(supabase, lesson, expect.anything(), 'CANCELLED');
  });
});
