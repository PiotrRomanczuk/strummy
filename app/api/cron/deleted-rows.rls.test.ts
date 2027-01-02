/**
 * The jobs that write to students about homework and about their week, on the
 * real database: a soft-deleted lesson or assignment is never mentioned. The jobs
 * read with the service role, so only their own filters keep such a row out. The
 * 24h lesson reminder has its own suite (lesson-reminders/route.rls.test.ts).
 *
 * The clock is pinned to a day in 2034. Everything a job queues carries that
 * moment in `scheduled_for`, which is how the suite finds and deletes its rows,
 * and no drain picks them up in between.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { GET as dueReminders } from './assignment-due-reminders/route';
import { GET as overdueCheck } from './assignment-overdue-check/route';
import { GET as weeklyDigest } from './weekly-digest/route';

type Job = (request: Request) => Promise<Response>;

const mockOurs = new Set<string>();
jest.mock('@/lib/notifications/queue-notification', () => {
  const real = jest.requireActual('@/lib/notifications/queue-notification');
  return {
    ...real,
    // The jobs select everybody: what they queue for others is dropped.
    queueNotification: async (params: { recipientUserId: string }) =>
      mockOurs.has(params.recipientUserId)
        ? real.queueNotification(params)
        : { success: true, skipped: true },
  };
});

const NOW = '2034-06-14T06:10:00.000Z';
const DELETED = { deleted_at: '2034-06-01T10:00:00.000Z' };

/** Only the date is fake: the requests to the database need real timers. */
const REAL_TIMERS = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;

describeIfRls('student jobs leave soft-deleted rows out', () => {
  const savedSecret = process.env.CRON_SECRET;
  let fx: TwoTeacherFixture;

  const run = async (job: Job) => {
    jest.useFakeTimers({ now: new Date(NOW), doNotFake: [...REAL_TIMERS] });
    try {
      const headers = { authorization: 'Bearer deleted-rows-suite' };
      const response = await job(new Request('http://localhost/api/cron', { headers }));
      expect(await response.json()).toMatchObject({ success: true });
    } finally {
      jest.useRealTimers();
    }
  };

  const pair = () => ({ teacher_id: fx.teacherA.id, student_id: fx.studentA1.id });

  /** What the job queued for the student in this run. */
  const queued = async (type: string) => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('entity_id, template_data')
      .eq('recipient_profile_id', fx.studentA1.id)
      .eq('notification_type', type)
      .eq('scheduled_for', NOW);
    expect(error).toBeNull();
    return data ?? [];
  };

  beforeAll(async () => {
    process.env.CRON_SECRET = 'deleted-rows-suite';
    fx = await seedTwoTeachers();
    mockOurs.add(fx.studentA1.id);
    actAsAnonymous(); // points the app's service client at the test stack
  }, 60_000);

  afterEach(async () => {
    const { error } = await fx.service.from('notification_queue').delete().eq('scheduled_for', NOW);
    expect(error).toBeNull();
  });

  // Lessons and homework go with the accounts.
  afterAll(async () => {
    process.env.CRON_SECRET = savedSecret;
    await fx?.cleanup();
  });

  it.each([
    ['a due reminder', dueReminders, 'assignment_due_reminder', '2034-06-16'],
    ['an overdue alert', overdueCheck, 'assignment_overdue_alert', '2034-06-13'],
  ])('%s is queued for the homework that is left', async (_what, job, type, due_date) => {
    const homework = { ...pair(), title: 'RLS homework', due_date };
    const kept = await seedRow(fx.service, 'assignments', homework);
    await seedRow(fx.service, 'assignments', { ...homework, ...DELETED });

    await run(job);

    expect((await queued(type)).map((row) => row.entity_id)).toEqual([kept]);
  });

  // `due_date` is a day: with the window's end included it was reminded of on two days.
  it('homework due on the first day of the next window waits for the next run', async () => {
    const homework = { ...pair(), title: 'RLS homework', due_date: '2034-06-17' };
    const later = await seedRow(fx.service, 'assignments', homework);
    await run(dueReminders);
    const told = (await queued('assignment_due_reminder')).map((row) => row.entity_id);
    expect(told).not.toContain(later);
  });

  it('the weekly digest counts and lists the lessons that are left', async () => {
    const { error } = await fx.service
      .from('notification_preferences')
      .update({ enabled: true })
      .eq('profile_id', fx.studentA1.id)
      .eq('notification_type', 'weekly_progress_digest');
    expect(error).toBeNull();
    const lastWeek = { ...pair(), scheduled_at: '2034-06-12T15:00:00.000Z', status: 'COMPLETED' };
    const nextWeek = { ...pair(), scheduled_at: '2034-06-15T15:00:00.000Z' };
    for (const extra of [{ title: 'Left' }, { title: 'Deleted', ...DELETED }]) {
      await seedRow(fx.service, 'lessons', { ...lastWeek, ...extra });
      await seedRow(fx.service, 'lessons', { ...nextWeek, ...extra });
    }

    await run(weeklyDigest);

    expect(await queued('weekly_progress_digest')).toMatchObject([
      { template_data: { lessonsCompleted: 1, upcomingLessons: [{ title: 'Left' }] } },
    ]);
  });
});
