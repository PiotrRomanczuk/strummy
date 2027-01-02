/**
 * The overdue job on the real database: open homework is told the day after it
 * was due, as one day late, and on no other day. Finished homework never is.
 *
 * The clock is set to 2061, so no other row of a shared database is due then.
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
import { GET } from './route';

const SECRET = 'rls-overdue-job';

describeIfRls('assignment-overdue-check — which day, and how many days late', () => {
  let fx: TwoTeacherFixture;
  let id: string;
  const previousSecret = process.env.CRON_SECRET;

  beforeAll(async () => {
    process.env.CRON_SECRET = SECRET;
    actAsAnonymous(); // points the app at the test stack; a cron has no session
    fx = await seedTwoTeachers();
    id = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS overdue',
      due_date: '2061-05-10',
    });
  }, 60_000);

  afterEach(async () => {
    jest.useRealTimers();
    await fx.service.from('notification_queue').delete().eq('entity_id', id);
  });

  afterAll(async () => {
    process.env.CRON_SECRET = previousSecret;
    await fx?.cleanup();
  });

  /** What a run at that moment answers, and the alerts it queued for the homework. */
  async function runAt(now: string) {
    jest.useFakeTimers({ now: new Date(now), advanceTimers: true });
    const response = await GET(
      new Request('http://localhost/api/cron/assignment-overdue-check', {
        headers: { authorization: `Bearer ${SECRET}` },
      })
    );
    const alerts = await fx.service
      .from('notification_queue')
      .select('template_data')
      .eq('entity_id', id);
    return { answer: await response.json(), alerts: alerts.data };
  }

  it.each(['2061-05-11T00:00:00Z', '2061-05-11T06:00:00Z', '2061-05-11T23:59:59Z'])(
    'a run at %s says one day',
    async (now) => {
      const { answer, alerts } = await runAt(now);
      expect(answer).toMatchObject({ success: true, queued: 1 });
      expect(alerts).toEqual([{ template_data: expect.objectContaining({ daysOverdue: 1 }) }]);
    }
  );

  // A second alert about the same due date is dropped later, when the queue is
  // sent, so a window that is too wide shows only here.
  it.each([
    ['on the day it is due', '2061-05-10T18:00:00Z'],
    ['two days after', '2061-05-12T00:00:00Z'],
  ])('a run %s queues nothing', async (_when, now) => {
    const { answer, alerts } = await runAt(now);
    expect(answer).toMatchObject({ success: true, count: 0 });
    expect(alerts).toEqual([]);
  });

  // Each has a month of its own: no case counts the homework of another.
  it.each([
    ['in_progress', '2061-06', { queued: 1 }],
    ['completed', '2061-07', { count: 0 }],
    ['cancelled', '2061-08', { count: 0 }],
  ])('homework that is %s, the day after it was due in %s: %j', async (status, month, told) => {
    await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `RLS ${status}`,
      due_date: `${month}-10`,
      status,
    });

    const { answer } = await runAt(`${month}-11T06:00:00Z`);
    expect(answer).toMatchObject({ success: true, ...told });
  });
});
