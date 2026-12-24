/**
 * New homework: the student's notice says who gave it and by when. The names
 * come back with the insert, so only a real database shows that the teacher
 * may read them.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { createAssignmentAction } from './assignment-edit';

describeIfRls('notice of new homework', () => {
  let fx: TwoTeacherFixture;
  let assignmentId: string | undefined;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default: the test-account guard blocks
    // them, and a teacher who is not one cannot read their profiles.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, {
      is_development: false,
      full_name: 'Anna Nowak',
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      is_development: false,
      full_name: 'Emma',
      locale: 'pl',
    });
    await actAs(fx.teacherA);
  }, 60_000);

  afterAll(async () => {
    if (assignmentId) {
      await fx.service.from('notification_queue').delete().eq('entity_id', assignmentId);
    }
    await fx?.cleanup();
  });

  it('is queued with both names, the task and the due date in the language of the student', async () => {
    const result = await createAssignmentAction({
      studentId: fx.studentA1.id,
      title: 'Wonderwall',
      description: 'Czysto, 80 bpm',
      dueDate: '2027-01-01',
    });
    if (!('assignmentId' in result)) throw new Error(result.error);
    assignmentId = result.assignmentId;

    const { data } = await fx.service
      .from('notification_queue')
      .select('notification_type, recipient_profile_id, template_data')
      .eq('entity_id', assignmentId);
    expect(data).toEqual([
      {
        notification_type: 'assignment_created',
        recipient_profile_id: fx.studentA1.id,
        template_data: {
          studentName: 'Emma',
          teacherName: 'Anna Nowak',
          assignmentTitle: 'Wonderwall',
          assignmentDescription: 'Czysto, 80 bpm',
          dueDate: 'piątek, 1 stycznia 2027',
          assignmentLink: expect.stringContaining(`/dashboard/assignments/${assignmentId}`),
        },
      },
    ]);
  });
});
