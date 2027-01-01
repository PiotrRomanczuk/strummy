/**
 * The recap queued when a lesson is completed goes out 30 minutes later, and
 * only if it still should: not for a lesson set back to another status, deleted
 * or moved to another student in the meantime. Migration
 * `cancel_pending_lesson_recap`.
 *
 * The lesson is changed the way the app changes it (the edit form's action and
 * the lessons API handlers, as its teacher); the queue is read with the service
 * client. Queue rows go away with the student's account.
 */

import { updateLessonAction } from '@/app/actions/lesson-edit';
import { deleteLessonHandler, updateLessonHandler } from '@/app/api/lessons/handlers';
import type { LessonInput } from '@/schemas/LessonSchema';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const TEACHER = { isAdmin: false, isTeacher: true, isStudent: false };
const SCHEDULED_AT = '2030-05-20T16:00:00.000Z';

describeIfRls('the queued recap of a lesson that changes again', () => {
  let fx: TwoTeacherFixture;
  let otherStudent: Awaited<ReturnType<typeof createRlsUser>>;
  let lessonId: string;

  const seedLesson = () =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS lekcja z podsumowaniem',
      scheduled_at: SCHEDULED_AT,
      notes: 'Pierwsza wersja',
    });
  /** Saves the lesson with the edit form's action. */
  const edit = async (
    values: { status?: LessonInput['status']; notes?: string },
    id = lessonId
  ) => {
    const result = await updateLessonAction(id, { scheduledAt: SCHEDULED_AT, ...values });
    expect(result).toEqual({ lessonId: id });
  };
  const queued = async (id = lessonId) => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('notification_type, recipient_profile_id, status, template_data')
      .eq('entity_id', id)
      .order('created_at');
    if (error) throw new Error(`notification_queue read failed: ${error.message}`);
    return data;
  };
  const statuses = async (id = lessonId) => (await queued(id)).map((row) => row.status);
  const asTeacher = () => ({ ...TEACHER, profileId: fx.teacherA.id });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    otherStudent = await createRlsUser(fx.service, 'student', `recap-other-${Date.now()}`, {
      is_development: false,
    });
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherA.id,
      student_id: otherStudent.id,
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (otherStudent) await fx.service.auth.admin.deleteUser(otherStudent.userId);
    await fx.cleanup();
  });

  beforeEach(async () => {
    lessonId = await seedLesson();
    await actAs(fx.teacherA);
    await edit({ status: 'COMPLETED' });
    expect(await statuses()).toEqual(['pending']);
  });

  it.each(['SCHEDULED', 'IN_PROGRESS', 'CANCELLED'] as const)(
    'is cancelled when the lesson goes back to %s',
    async (status) => {
      await edit({ status });
      expect(await statuses()).toEqual(['cancelled']);
    }
  );

  it('is cancelled when the lesson is deleted', async () => {
    const result = await deleteLessonHandler(
      fx.teacherA.client,
      { id: fx.teacherA.userId },
      asTeacher(),
      lessonId
    );
    expect(result).toEqual({ status: 200 });
    expect(await statuses()).toEqual(['cancelled']);
  });

  it('is cancelled when the lesson moves to another student, who gets none', async () => {
    const { status } = await updateLessonHandler(
      fx.teacherA.client,
      { id: fx.teacherA.userId },
      asTeacher(),
      lessonId,
      { student_id: otherStudent.id }
    );
    expect(status).toBe(200);
    expect(await queued()).toMatchObject([
      { recipient_profile_id: fx.studentA1.id, status: 'cancelled' },
    ]);
  });

  it('is queued anew, with the current notes, when the lesson is completed again', async () => {
    await edit({ status: 'SCHEDULED' });
    await edit({ status: 'COMPLETED', notes: 'Poprawiona wersja' });
    expect(await queued()).toMatchObject([
      { status: 'cancelled', template_data: { notes: 'Pierwsza wersja' } },
      { status: 'pending', template_data: { notes: 'Poprawiona wersja' } },
    ]);
  });

  it('goes to the new student when one update both moves and completes the lesson', async () => {
    await edit({ status: 'SCHEDULED' });
    const { error } = await fx.teacherA.client
      .from('lessons')
      .update({ student_id: otherStudent.id, status: 'COMPLETED' })
      .eq('id', lessonId);
    expect(error).toBeNull();
    expect(await queued()).toMatchObject([
      { recipient_profile_id: fx.studentA1.id, status: 'cancelled' },
      { recipient_profile_id: otherStudent.id, status: 'pending' },
    ]);
  });

  it('stays when a completed lesson is only edited', async () => {
    await edit({ status: 'COMPLETED', notes: 'Literówka poprawiona' });
    expect(await statuses()).toEqual(['pending']);
  });

  it('is the only thing cancelled: other lessons, other notices and sent recaps stay', async () => {
    const other = await seedLesson();
    await edit({ status: 'COMPLETED' }, other);
    const about = {
      recipient_profile_id: fx.studentA1.id,
      entity_type: 'lesson',
      template_data: {},
    };
    const later = '2099-01-01T00:00:00Z';
    await seedRow(fx.service, 'notification_queue', {
      ...about,
      entity_id: lessonId,
      notification_type: 'lesson_reminder_24h',
      scheduled_for: later,
    });
    await seedRow(fx.service, 'notification_queue', {
      ...about,
      entity_id: lessonId,
      notification_type: 'lesson_recap',
      scheduled_for: later,
      status: 'sent',
    });

    await edit({ status: 'SCHEDULED' });

    const left = (await queued()).map((row) => `${row.notification_type}: ${row.status}`).sort();
    expect(left).toEqual([
      'lesson_recap: cancelled',
      'lesson_recap: sent',
      'lesson_reminder_24h: pending',
    ]);
    expect(await statuses(other)).toEqual(['pending']);
  });
});
