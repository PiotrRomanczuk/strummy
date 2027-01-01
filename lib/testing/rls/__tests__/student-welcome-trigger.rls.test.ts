/**
 * tr_notify_student_welcome (20261203135000): the welcome email is queued
 * once, when a signed-in student completes onboarding — never with the
 * invite, never for a teacher, never with a placeholder teacher or link.
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

type QueueRow = { id: string; template_data: Record<string, unknown> };

describeIfRls('tr_notify_student_welcome — welcome after onboarding', () => {
  let fx: TwoTeacherFixture;

  const welcomeRows = async (profileId: string): Promise<QueueRow[]> => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('id, template_data')
      .eq('notification_type', 'student_welcome')
      .eq('recipient_profile_id', profileId);
    if (error) throw new Error(`queue read failed: ${error.message}`);
    return (data ?? []) as QueueRow[];
  };

  const setOnboarded = async (profileId: string, value: boolean) => {
    const { error } = await fx.service
      .from('profiles')
      .update({ onboarding_completed: value })
      .eq('id', profileId);
    if (error) throw new Error(`profile update failed: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await setOnboarded(fx.studentA1.id, false);
    await setOnboarded(fx.teacherA.id, false);
  }, 30_000);

  afterAll(async () => {
    if (fx) {
      await fx.service
        .from('notification_queue')
        .delete()
        .eq('notification_type', 'student_welcome')
        .in('recipient_profile_id', [fx.studentA1.id, fx.teacherA.id]);
      await fx.cleanup();
    }
  });

  it('queues nothing while the student has not finished onboarding', async () => {
    expect(await welcomeRows(fx.studentA1.id)).toHaveLength(0);
  });

  it('queues one welcome with the real teacher name when onboarding completes', async () => {
    await setOnboarded(fx.studentA1.id, true);
    const rows = await welcomeRows(fx.studentA1.id);
    expect(rows).toHaveLength(1);
    const { data: teacher } = await fx.service
      .from('profiles')
      .select('full_name')
      .eq('id', fx.teacherA.id)
      .single();
    expect(teacher?.full_name).toBeTruthy();
    expect(rows[0].template_data.teacherName).toBe(teacher?.full_name);
    expect(rows[0].template_data).not.toHaveProperty('loginLink');
    expect(JSON.stringify(rows[0].template_data)).not.toMatch(/example\.com|Your Teacher/);
  });

  it('does not queue a second welcome when onboarding is completed again', async () => {
    await setOnboarded(fx.studentA1.id, false);
    await setOnboarded(fx.studentA1.id, true);
    expect(await welcomeRows(fx.studentA1.id)).toHaveLength(1);
  });

  it('queues nothing for a teacher completing onboarding', async () => {
    await setOnboarded(fx.teacherA.id, true);
    expect(await welcomeRows(fx.teacherA.id)).toHaveLength(0);
  });
});
