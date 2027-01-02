/**
 * The teacher is told once that homework is done, whichever way the student
 * finishes it: through the real actions, on the real database.
 *
 * Delivery (preferences, mail, retries) is not tested here.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { updateAssignmentStatusAction } from './assignment-status';
import { submitChordQuizSession } from './chord-quiz';

describeIfRls('notice of finished homework', () => {
  let fx: TwoTeacherFixture;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const ids: string[] = [];

  const homework = async (extra: Record<string, unknown>) => {
    const id = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `RLS notice ${token}`,
      ...extra,
    });
    ids.push(id);
    return id;
  };
  const inbox = async (profileId: string, id: string) => {
    const { data } = await fx.service
      .from('in_app_notifications')
      .select('notification_type')
      .eq('profile_id', profileId)
      .eq('entity_id', id);
    return (data ?? []).map((row) => row.notification_type as string);
  };
  const statusOf = async (id: string) => {
    const { data } = await fx.service.from('assignments').select('status').eq('id', id).single();
    return data?.status as string;
  };
  const playDrill = (id: string) =>
    submitChordQuizSession(
      [{ chord_id: 'C-open', selected_answer: 'C', is_correct: true, response_time_ms: 900 }],
      id
    );

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    await actAs(fx.studentA1);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('in_app_notifications').delete().in('entity_id', ids);
    await fx.cleanup();
  });

  // A second device or a tab opened earlier still offers "Mark complete".
  it('the teacher is told once, also when the student completes it again', async () => {
    const id = await homework({ status: 'in_progress' });
    await updateAssignmentStatusAction(id, 'completed');
    await expect(updateAssignmentStatusAction(id, 'completed')).resolves.toEqual({
      success: true,
      newStatus: 'completed',
    });
    expect(await inbox(fx.teacherA.id, id)).toEqual(['assignment_completed']);
  });

  it('the teacher is told once when a chord drill finishes it, also after another round', async () => {
    const id = await homework({ chord_drill: { chord_ids: ['C-open'] } });
    await playDrill(id);
    expect(await statusOf(id)).toBe('completed');
    await playDrill(id);
    expect(await inbox(fx.teacherA.id, id)).toEqual(['assignment_completed']);
  });

  it('a drill whose homework cannot be read is still recorded, without a notice', async () => {
    const id = await homework({ chord_drill: { chord_ids: ['C-open'] } });
    expect(await withFailingRequest({ table: 'assignments' }, () => playDrill(id))).toEqual({
      success: true,
      inserted: 1,
    });
    expect(await statusOf(id)).toBe('completed');
    expect(await inbox(fx.teacherA.id, id)).toEqual([]);
  });

  it('nobody is told about a drill that was refused', async () => {
    const id = await homework({ status: 'cancelled', chord_drill: { chord_ids: ['C-open'] } });
    expect(await playDrill(id)).toHaveProperty('error');
    expect(await inbox(fx.teacherA.id, id)).toEqual([]);
  });
});
