/**
 * GET /api/cron/lesson-reminders on the real database: which lessons get a
 * reminder, how often, and what it says. The job reads with the service role,
 * so only its own filters keep a lesson out.
 *
 * The clock is pinned to days in 2033, so on a shared stack the job selects only
 * the lessons seeded here. Mail is not sent: with student e-mails switched off a
 * reminder is delivered in the app, and the row a sent mail leaves in
 * `notification_log` is seeded.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { processQueuedNotifications } from '@/lib/services/notification-queue-processor';
import { GET } from './route';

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

/** Above anything another drain of a shared stack has waiting, so a batch of one is ours. */
const TOP_PRIORITY = 10_000;

describeIfRls('lesson-reminders on the real database', () => {
  const savedEnv = { ...process.env };
  const lessonIds: string[] = [];
  const runIds: string[] = [];
  let fx: TwoTeacherFixture;

  /** The history row the dispatcher leaves for a run of this job. */
  const recordRun = async (startedAt: string, status: 'success' | 'error' = 'success') => {
    const id = await seedRow(fx.service, 'cron_runs', {
      job: 'lesson-reminders',
      window_key: startedAt.slice(0, 10),
      status,
      started_at: startedAt,
      finished_at: startedAt,
    });
    runIds.push(id);
  };

  /** Runs the job as the dispatcher does, at the given moment. */
  const remindAt = async (now: string) => {
    jest.useFakeTimers({ now: new Date(now), doNotFake: [...REAL_TIMERS] });
    try {
      const headers = { authorization: 'Bearer reminder-suite' };
      const response = await GET(new Request('http://localhost/api/cron', { headers }));
      return await response.json();
    } finally {
      jest.useRealTimers();
      await recordRun(now);
    }
  };

  const seedLesson = async (scheduledAt: string, values: Record<string, unknown> = {}) => {
    const id = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS reminder',
      scheduled_at: scheduledAt,
      ...values,
    });
    lessonIds.push(id);
    return id;
  };

  const remindersOf = async (lessonId: string) => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('id, status, recipient_profile_id, template_data')
      .eq('notification_type', 'lesson_reminder_24h')
      .eq('entity_id', lessonId)
      .order('created_at');
    expect(error).toBeNull();
    return data ?? [];
  };

  /** Delivers the lesson's newest reminder now, whatever day the job was pinned to. */
  const deliverLast = async (lessonId: string) => {
    const last = (await remindersOf(lessonId)).at(-1);
    await updateRow(fx.service, 'notification_queue', last?.id, {
      priority: TOP_PRIORITY,
      scheduled_for: new Date().toISOString(),
    });
    await processQueuedNotifications(1);
    return (await remindersOf(lessonId)).at(-1)?.status;
  };

  beforeAll(async () => {
    process.env.CRON_SECRET = 'reminder-suite';
    delete process.env.STUDENT_EMAILS_ENABLED;
    delete process.env.STUDENT_EMAIL_TYPES;
    fx = await seedTwoTeachers();
    actAsAnonymous(); // points the app's service client at the test stack
  }, 60_000);

  // Every test starts the day after a run that went well.
  beforeEach(() => recordRun('2033-06-13T06:00:00.000Z'));

  afterEach(async () => {
    await fx.service.from('cron_runs').delete().in('id', runIds.splice(0));
    const ids = lessonIds.splice(0);
    for (const table of ['notification_queue', 'notification_log']) {
      await fx.service.from(table).delete().in('entity_id', ids);
    }
    await fx.service.from('lessons').delete().in('id', ids);
  });

  afterAll(async () => {
    process.env = savedEnv;
    await fx?.cleanup();
  });

  it.each([
    ['just before the window', '2033-06-15T05:59:59.999Z', 0],
    ['at its first moment', '2033-06-15T06:00:00.000Z', 1],
    ['at its last moment', '2033-06-16T05:59:59.999Z', 1],
    ['at the first moment of the next one', '2033-06-16T06:00:00.000Z', 0],
  ])('a run at 06:25 and a lesson %s', async (_when, scheduledAt, reminders) => {
    const lesson = await seedLesson(scheduledAt);
    await remindAt('2033-06-14T06:25:00.000Z');
    expect(await remindersOf(lesson)).toHaveLength(reminders);
  });

  // 06:30 UTC is 08:30 in Warsaw in summer. Vercel starts the 06:00 cron at any
  // minute of 06:xx; a start may slip further, or a failed run be repeated later.
  it.each([
    ['06:05', '06:50'],
    ['06:50', '06:05'],
    ['06:00', '07:00'],
    ['06:10', '14:00'],
    ['14:00', '06:10'],
  ])(
    'a lesson at 08:30 is reminded once when the runs start at %s and %s',
    async (first, second) => {
      const lesson = await seedLesson('2033-06-16T06:30:00.000Z');
      await remindAt(`2033-06-14T${first}:00.000Z`);
      await remindAt(`2033-06-15T${second}:00.000Z`);
      expect(await remindersOf(lesson)).toHaveLength(1);
    }
  );

  it.each([
    ['without a run', async () => undefined],
    ['whose run failed', () => recordRun('2033-06-14T06:00:00.000Z', 'error')],
  ])('after a day %s it also reminds of the lessons left out, once', async (_what, missed) => {
    await missed();
    const underWay = await seedLesson('2033-06-15T06:10:00.000Z');
    const sameDay = await seedLesson('2033-06-15T15:00:00.000Z');
    const nextDay = await seedLesson('2033-06-16T15:00:00.000Z');

    await expect(remindAt('2033-06-15T06:20:00.000Z')).resolves.toMatchObject({ total: 2 });
    // The day after is a regular one again.
    await expect(remindAt('2033-06-16T06:05:00.000Z')).resolves.toMatchObject({ count: 0 });

    expect(await remindersOf(underWay)).toEqual([]);
    expect(await remindersOf(sameDay)).toHaveLength(1);
    expect(await remindersOf(nextDay)).toHaveLength(1);
  });

  it('names the day in the notice, right also for a lesson later the same day', async () => {
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { locale: 'en' });
    const lesson = await seedLesson('2033-06-15T15:00:00.000Z');
    await remindAt('2033-06-15T06:20:00.000Z');
    expect(await deliverLast(lesson)).toBe('sent');

    const { data } = await fx.service
      .from('in_app_notifications')
      .select('title, body')
      .eq('entity_id', lesson);
    expect(data).toEqual([
      {
        title: 'Upcoming Lesson',
        body: expect.stringMatching(/^You have a lesson on Wednesday, June 15, 2033 at 5:00\sPM$/),
      },
    ]);
  });

  it('reminds only of a scheduled lesson that has not been deleted', async () => {
    const at = '2033-06-15T15:00:00.000Z';
    const scheduled = await seedLesson(at);
    const others = [
      await seedLesson(at, { status: 'IN_PROGRESS' }),
      await seedLesson(at, { status: 'COMPLETED' }),
      await seedLesson(at, { status: 'CANCELLED' }),
      await seedLesson(at, { deleted_at: '2033-06-01T10:00:00.000Z' }),
    ];

    await expect(remindAt('2033-06-14T06:00:00.000Z')).resolves.toMatchObject({ total: 1 });

    expect(await remindersOf(scheduled)).toMatchObject([
      { status: 'pending', recipient_profile_id: fx.studentA1.id },
    ]);
    for (const lesson of others) expect(await remindersOf(lesson)).toEqual([]);
  });

  it('queues one reminder when the job runs twice', async () => {
    const lesson = await seedLesson('2033-06-15T15:00:00.000Z');
    await remindAt('2033-06-14T06:00:00.000Z');
    await remindAt('2033-06-14T18:40:00.000Z');
    expect(await remindersOf(lesson)).toHaveLength(1);
  });

  it('does not send a second reminder for a lesson it has already reminded of', async () => {
    const lesson = await seedLesson('2033-06-15T15:00:00.000Z');
    await remindAt('2033-06-14T06:00:00.000Z');
    const [first] = await remindersOf(lesson);
    await updateRow(fx.service, 'notification_queue', first.id, { status: 'sent' });
    await seedRow(fx.service, 'notification_log', {
      notification_type: 'lesson_reminder_24h',
      recipient_profile_id: fx.studentA1.id,
      recipient_email: fx.studentA1.email,
      status: 'sent',
      subject: 'Upcoming Lesson Reminder',
      template_data: first.template_data,
      entity_type: 'lesson',
      entity_id: lesson,
    });

    await remindAt('2033-06-14T18:40:00.000Z');

    expect(await deliverLast(lesson)).toBe('cancelled');
  });

  it.each([
    ['pl', '2033-06-15T15:00:00.000Z', 'środa, 15 czerwca 2033', /^17:00$/],
    ['pl', '2033-12-14T16:00:00.000Z', 'środa, 14 grudnia 2033', /^17:00$/],
    ['pl', '2033-06-15T22:30:00.000Z', 'czwartek, 16 czerwca 2033', /^0:30$/],
    ['en', '2033-06-15T15:00:00.000Z', 'Wednesday, June 15, 2033', /^5:00\sPM$/],
  ])('writes to a student reading %s of a lesson at %s', async (locale, at, date, time) => {
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { locale });
    const lesson = await seedLesson(at);
    const dayBefore = new Date(Date.parse(at) - 24 * 60 * 60 * 1000).toISOString();
    await remindAt(`${dayBefore.slice(0, 10)}T06:00:00.000Z`);
    expect(await remindersOf(lesson)).toMatchObject([
      {
        template_data: {
          lessonDate: date,
          lessonTime: expect.stringMatching(time),
          scheduledAt: at,
        },
      },
    ]);
  });
});
