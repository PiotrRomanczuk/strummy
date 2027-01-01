/**
 * The overdue job on the real database: homework due yesterday is one day late.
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

describeIfRls('assignment-overdue-check — how many days late', () => {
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

  it.each(['2061-05-11T00:00:00Z', '2061-05-11T06:00:00Z', '2061-05-11T23:59:59Z'])(
    'a run at %s says one day',
    async (now) => {
      jest.useFakeTimers({ now: new Date(now), advanceTimers: true });
      const response = await GET(
        new Request('http://localhost/api/cron/assignment-overdue-check', {
          headers: { authorization: `Bearer ${SECRET}` },
        })
      );
      expect(await response.json()).toMatchObject({ success: true, queued: 1 });
      const { data } = await fx.service
        .from('notification_queue')
        .select('template_data')
        .eq('entity_id', id);
      expect(data).toEqual([{ template_data: expect.objectContaining({ daysOverdue: 1 }) }]);
    }
  );
});
