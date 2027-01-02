/**
 * @jest-environment node
 *
 * The link in an assignment mail is relative when no app URL is configured,
 * never a placeholder domain.
 */

import { createAssignmentHandler } from './handlers';
import { queueNotification } from '@/lib/services/notification-service';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/notification-service', () => ({ queueNotification: jest.fn() }));
jest.mock('@/lib/access/teacher-student-check', () => ({
  canActOnStudent: jest.fn().mockResolvedValue(true),
}));
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
  createLogger: () => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn() }),
}));

const URL_VARS = ['NEXT_PUBLIC_APP_URL', 'NEXT_PUBLIC_API_BASE_URL_REMOTE'];

it('queues a relative link when no app URL is set', async () => {
  const saved = { ...process.env };
  URL_VARS.forEach((name) => delete process.env[name]);
  const rows: Record<string, unknown> = {
    profiles: { id: 'student-1', is_student: true },
    assignments: { id: 'assignment-1', title: 'Scales', due_date: null },
  };
  const supabase = {
    from: (table: string) => {
      const query: Record<string, unknown> = {
        single: async () => ({ data: rows[table], error: null }),
      };
      for (const method of ['select', 'eq', 'is', 'insert']) query[method] = () => query;
      return query;
    },
  };

  await createAssignmentHandler(
    supabase as never,
    'teacher-1',
    { isAdmin: false, isTeacher: true } as never,
    { title: 'Scales', teacher_id: 'teacher-1', student_id: 'student-1' } as never
  );

  expect(queueNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      templateData: expect.objectContaining({
        assignmentLink: '/dashboard/assignments/assignment-1',
      }),
    })
  );
  process.env = saved;
});
