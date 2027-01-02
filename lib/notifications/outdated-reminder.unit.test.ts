/**
 * What stops a waiting reminder is tested on the real database
 * (ended-collaboration-notices.rls.test.ts); here, a database that fails.
 *
 * @jest-environment node
 */

import { outdatedReminderReason } from './outdated-reminder';

it.each([
  'lesson_reminder_24h',
  'assignment_due_reminder',
  'assignment_overdue_alert',
  'payment_requested',
  'payment_reminder',
  'package_expiring',
  'lesson_cancelled',
  'lesson_rescheduled',
])(
  '%s: throws when the database does not answer, so nothing is sent on a guess',
  async (notification_type) => {
    const error = { message: 'connection reset' };
    const query: Record<string, unknown> = { maybeSingle: async () => ({ data: null, error }) };
    for (const method of ['select', 'eq', 'is', 'in', 'gte']) query[method] = () => query;
    const client = { from: () => query } as never;
    await expect(
      outdatedReminderReason(client, { notification_type, entity_id: 'x' })
    ).rejects.toThrow('connection reset');
  }
);
