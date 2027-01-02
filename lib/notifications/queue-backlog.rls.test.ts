/**
 * Which rows of the real notification queue count as backlog.
 *
 * The queue is shared, so "now" lies in the Middle Ages, where nothing else is due,
 * and goes back 20 minutes with every real minute: rows of a run killed two minutes
 * ago or more are not due yet. The rows are marked as claimed, so no drain sends
 * them, and go before the lease does, so the next run does not count them.
 */
import '@/tests/helpers/no-log-persist';

import { createRlsUser, createServiceClient, describeIfRls } from '@/lib/testing/rls';
import { withQueueLease } from '@/lib/testing/rls/drain-queue';
import { QUEUE_BACKLOG_ALARM_MINUTES, readQueueBacklog } from './queue-backlog';

describeIfRls('readQueueBacklog', () => {
  const service = createServiceClient();
  const now = new Date(-20 * Date.now());
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  let student: Awaited<ReturnType<typeof createRlsUser>> | undefined;

  const seedQueue = async (rows: { scheduled_for: string; status: string }[]) => {
    const { error } = await service.from('notification_queue').insert(
      rows.map((row) => ({
        ...row,
        notification_type: 'assignment_due_reminder',
        recipient_profile_id: student!.id,
        template_data: {},
        entity_type: 'assignment',
        entity_id: crypto.randomUUID(),
        claimed_at: new Date().toISOString(),
      }))
    );
    if (error) throw new Error(`seed notification_queue failed: ${error.message}`);
  };

  const clearQueue = async () => {
    const { error } = await service
      .from('notification_queue')
      .delete()
      .eq('recipient_profile_id', student!.id);
    if (error) throw new Error(`clear notification_queue failed: ${error.message}`);
  };

  beforeAll(async () => {
    student = await createRlsUser(service, 'student', 'queue-backlog');
  }, 30_000);

  afterAll(async () => {
    if (!student) return;
    await clearQueue().finally(() => service.auth.admin.deleteUser(student!.userId));
  });

  it('counts the pending rows at least an hour late and reports the oldest one', () =>
    withQueueLease(service, async () => {
      try {
        await seedQueue([
          { status: 'pending', scheduled_for: minutesAgo(QUEUE_BACKLOG_ALARM_MINUTES - 1) },
        ]);
        await expect(readQueueBacklog(now)).resolves.toMatchObject({ overdue: 0, isStale: false });

        await seedQueue([
          { status: 'pending', scheduled_for: minutesAgo(QUEUE_BACKLOG_ALARM_MINUTES) },
          { status: 'pending', scheduled_for: minutesAgo(90) },
          { status: 'sent', scheduled_for: minutesAgo(120) },
        ]);
        const backlog = await readQueueBacklog(now);
        expect(backlog).toMatchObject({ overdue: 2, oldestAgeMinutes: 90, isStale: true });
        expect(Date.parse(backlog.oldestDueAt!)).toBe(Date.parse(minutesAgo(90)));
      } finally {
        await clearQueue();
      }
    }));
});
