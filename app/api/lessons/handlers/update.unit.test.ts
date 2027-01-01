/** updateLessonHandler: songs that could not be saved are a 500, a calendar that did not follow a warning. */
jest.mock('../utils', () => ({
  handleLessonSongsUpdate: jest.fn(),
  prepareLessonForDb: jest.fn((data: object) => ({ ...data })),
}));
jest.mock('@/lib/services/calendar-lesson-sync', () => ({
  syncLessonUpdate: jest.fn(async () => ({ failed: false })),
}));
jest.mock('@/lib/access/lesson-access', () => ({ lessonEditableBy: jest.fn(async () => true) }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));
jest.mock('@/lib/notifications/lesson-change-mail', () => ({ queueLessonChangeMail: jest.fn() }));

import { syncLessonUpdate } from '@/lib/services/calendar-lesson-sync';
import { queueLessonChangeMail } from '@/lib/notifications/lesson-change-mail';
import { handleLessonSongsUpdate } from '../utils';
import { updateLessonHandler } from './update';
import type { SupabaseClient, UserProfile } from './types';

const teacher: UserProfile = { isAdmin: false, isTeacher: true, isStudent: false };
const lesson = { id: 'l1' };
const before = { status: 'CANCELLED', scheduled_at: '2035-06-01T12:00:00Z', student_id: 's1' };
const single = async () => ({ data: lesson, error: null });
const supabase = {
  from: () => ({
    select: () => ({ eq: () => ({ single }) }),
    update: () => ({ eq: () => ({ select: () => ({ single }) }) }),
  }),
} as unknown as SupabaseClient;
jest.mock('../lesson-status', () => ({
  lessonBefore: jest.fn(async () => before),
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

  it.each([
    [
      'with the lesson',
      {},
      { status: 200, lesson: { id: 'l1', warnings: ['calendar_not_updated'] } },
    ],
    [
      'next to the songs error',
      { error: 'Could not save the songs of the lesson' },
      {
        status: 500,
        error: 'Could not save the songs of the lesson',
        warnings: ['calendar_not_updated'],
      },
    ],
  ])('says %s that the calendar was not updated', async (_where, songs, answer) => {
    (syncLessonUpdate as jest.Mock).mockResolvedValueOnce({ failed: true });
    (handleLessonSongsUpdate as jest.Mock).mockResolvedValue(songs);
    const body = { status: 'CANCELLED', song_ids: ['00000000-0000-4000-a000-000000000009'] };

    await expect(updateLessonHandler(supabase, { id: 'u1' }, teacher, 'l1', body)).resolves.toEqual(
      answer
    );
  });
});

describe('updateLessonHandler — length and format', () => {
  it('saves both and sends the new length to the calendar', async () => {
    const write = jest.fn(() => ({ eq: () => ({ select: () => ({ single }) }) }));
    const client = { from: () => ({ update: write }) } as unknown as SupabaseClient;

    await updateLessonHandler(client, { id: 'u1' }, teacher, 'l1', {
      duration_minutes: 90,
      format: 'video',
    });

    expect(write).toHaveBeenCalledWith({ duration_minutes: 90, format: 'video' });
    expect(syncLessonUpdate).toHaveBeenLastCalledWith(
      client,
      lesson,
      expect.objectContaining({ duration_minutes: 90 }),
      undefined
    );
  });
});

describe('updateLessonHandler — mail to the student', () => {
  it.each([{ status: 'CANCELLED' }, { scheduled_at: '2035-06-08T12:00:00.000Z' }])(
    'hands %j over with the lesson before it',
    async (body) => {
      await updateLessonHandler(supabase, { id: 'u1' }, teacher, 'l1', body);
      expect(queueLessonChangeMail).toHaveBeenLastCalledWith(lesson, before);
    }
  );
});
