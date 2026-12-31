/**
 * Cancelling and restoring a lesson through the real actions, under the
 * teacher's own session: what the lesson remembers about its Google event.
 * Google itself is faked.
 *
 * @see lib/services/calendar-lesson-sync.ts
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { confirmLessonAttendance } from './lesson-attendance';
import { updateLessonAction } from './lesson-edit';

const mockCreate = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/lib/google', () => ({
  createGoogleCalendarEvent: (...args: unknown[]) => mockCreate(...args),
  updateGoogleCalendarEvent: jest.fn(),
  deleteGoogleCalendarEvent: (...args: unknown[]) => mockDelete(...args),
}));

describeIfRls('a lesson’s Google event when it is cancelled and restored', () => {
  let fx: TwoTeacherFixture;
  const firstEvent = `rls-event-${randomUUID()}`;
  const scheduledAt = new Date(Date.now() - 3_600_000).toISOString();

  const eventId = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('google_event_id')
      .eq('id', fx.lessonA.id)
      .single();
    if (error) throw new Error(error.message);
    return data.google_event_id;
  };
  const save = (status: 'SCHEDULED' | 'CANCELLED') =>
    updateLessonAction(fx.lessonA.id, { scheduledAt, status });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    const { error } = await fx.service
      .from('user_integrations')
      .insert({ user_id: fx.teacherA.userId, provider: 'google', access_token: 'rls-fake' });
    if (error) throw new Error(error.message);
  }, 60_000);

  afterAll(async () => {
    await fx?.service.from('user_integrations').delete().eq('user_id', fx.teacherA.userId);
    await fx?.cleanup();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockCreate.mockImplementation(async () => ({ eventId: `rls-event-${randomUUID()}` }));
    await updateRow(fx.service, 'lessons', fx.lessonA.id, {
      status: 'SCHEDULED',
      scheduled_at: scheduledAt,
      google_event_id: firstEvent,
    });
    await actAs(fx.teacherA);
  });

  it('removes the event on cancel and creates one on restore', async () => {
    await expect(save('CANCELLED')).resolves.toEqual({ lessonId: fx.lessonA.id });
    expect(mockDelete).toHaveBeenCalledWith(fx.teacherA.userId, firstEvent);
    await expect(eventId()).resolves.toBeNull();

    await expect(save('SCHEDULED')).resolves.toEqual({ lessonId: fx.lessonA.id });
    expect(mockCreate).toHaveBeenCalledTimes(1);
    await expect(eventId()).resolves.toMatch(/^rls-event-/);
  });

  it('does the same for “did not take place” and its correction', async () => {
    await confirmLessonAttendance(fx.lessonA.id, 'not_held');
    await expect(eventId()).resolves.toBeNull();

    await confirmLessonAttendance(fx.lessonA.id, 'held', 'not_held');
    expect(mockCreate).toHaveBeenCalledTimes(1);
    await expect(eventId()).resolves.toMatch(/^rls-event-/);
  });

  it('warns from the attendance answer when Google refuses', async () => {
    mockDelete.mockRejectedValueOnce(new Error('Google API error'));

    await expect(confirmLessonAttendance(fx.lessonA.id, 'not_held')).resolves.toEqual({
      lessonId: fx.lessonA.id,
      warnings: ['calendar_not_updated'],
    });
  });

  it('saves the lesson and warns when Google refuses', async () => {
    mockDelete.mockRejectedValueOnce(new Error('Google API error'));

    await expect(save('CANCELLED')).resolves.toEqual({
      lessonId: fx.lessonA.id,
      warnings: ['calendar_not_updated'],
    });
    await expect(eventId()).resolves.toBe(firstEvent);
  });
});
