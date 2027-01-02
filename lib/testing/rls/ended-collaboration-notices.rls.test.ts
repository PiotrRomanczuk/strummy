/**
 * Once a collaboration has ended nobody hears about its lessons and homework
 * (owner decision 2026-12-24): not from the jobs, not from a reminder that was
 * already waiting, and the former teacher not about finished homework.
 *
 * Student A1 is taught by teacher B, the collaboration with teacher A has ended,
 * and an admin gave A1 homework without ever teaching them (no link). All gave
 * the same things, so a rule that looks only at the student, or asks "is there
 * an active link", is caught. Only SMTP is faked.
 */
import '@/tests/helpers/no-log-persist';
import { GET as dueReminders } from '@/app/api/cron/assignment-due-reminders/route';
import { GET as overdueCheck } from '@/app/api/cron/assignment-overdue-check/route';
import { GET as lessonReminders } from '@/app/api/cron/lesson-reminders/route';
import { updateAssignmentStatusAction } from '@/app/actions/assignment-status';
import { retryFailedNotifications } from '@/lib/services/notification-queue-processor';
import { cleanUpAll } from './clean-up';
import { drainQueue } from './drain-queue';
import {
  actAs,
  closeCollaboration,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

type Giver = 'former teacher' | 'teacher' | 'admin';
type Table = 'lessons' | 'assignments';
type Row = Record<string, unknown>;

const mockSend = jest.fn();
jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async () => mockSend() },
  isSmtpConfigured: () => true,
}));

let mockStudentId = '';
/** Another run pins its jobs to the same day: what they would queue for its student is dropped. */
jest.mock('@/lib/notifications/queue-notification', () => {
  const real = jest.requireActual('@/lib/notifications/queue-notification');
  return {
    ...real,
    queueNotification: async (params: { recipientUserId: string }) =>
      params.recipientUserId === mockStudentId
        ? real.queueNotification(params)
        : { success: true, skipped: true },
  };
});
jest.mock('@/lib/email/retry-handler', () => {
  const real = jest.requireActual('@/lib/email/retry-handler');
  const isOurs = (row: { recipient_profile_id: string }) =>
    row.recipient_profile_id === mockStudentId;
  return {
    ...real,
    getRetryableNotifications: async () =>
      (await real.getRetryableNotifications(1000)).filter(isOurs),
    processDeadLetterQueue: async () => 0,
  };
});

/** The jobs run on this day: what they queue carries it, and no drain picks it up. */
const NOW = '2035-06-14T06:10:00.000Z';
const TOMORROW = '2035-06-15T15:00:00.000Z';
/** For the rows seeded to be drained: on NOW the jobs of another run queue for this student too. */
const SEEDED = '2035-06-14T06:11:00.000Z';
const MINUTE = 60_000;

describeIfRls('nobody hears about an ended collaboration', () => {
  const savedEnv = { ...process.env };
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  const read = async (table: string, columns: string, filter: Row): Promise<Row[]> => {
    const { data, error } = await fx.service.from(table).select(columns).match(filter);
    expect(error).toBeNull();
    return (data ?? []) as unknown as Row[];
  };
  const link = async (teacherId: string) => {
    const pair = { p_teacher_id: teacherId, p_student_id: mockStudentId };
    expect((await fx.service.rpc('ensure_teacher_student_link', pair)).error).toBeNull();
  };
  const endLinkWithA = () => closeCollaboration(fx.service, fx.teacherA.id, mockStudentId);
  const seed = async (table: Table, giver: Giver, values: Row = {}) => {
    const teachers = { 'former teacher': fx.teacherA, teacher: fx.teacherB, admin };
    const id = await seedRow(fx.service, table, {
      teacher_id: teachers[giver].id,
      student_id: mockStudentId,
      title: giver,
      ...(table === 'lessons' && { scheduled_at: TOMORROW }),
      ...values,
    });
    // A lesson written by the server starts a collaboration again.
    if (table === 'lessons' && giver === 'former teacher') await endLinkWithA();
    return id;
  };

  beforeAll(async () => {
    process.env.CRON_SECRET = 'ended-suite';
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    fx = await seedTwoTeachers();
    mockStudentId = fx.studentA1.id;
    admin = await createRlsUser(fx.service, 'admin', `ended-${Date.now().toString(36)}`);
    // A demo account gets no mail and may not finish homework.
    await updateRow(fx.service, 'profiles', mockStudentId, { is_development: false });
    await link(fx.teacherB.id);
    await endLinkWithA();
    await actAs(fx.studentA1);
  }, 60_000);

  afterAll(async () => {
    process.env = savedEnv;
    if (fx) await cleanUpAll(fx, [admin]);
  });

  /** Runs a job on that day; returns what it queued for the student. */
  const run = async (job: (request: Request) => Promise<Response>) => {
    // Only the date is fake: the requests to the database need real timers.
    const doNotFake = ['nextTick', 'performance', 'queueMicrotask', 'setTimeout'] as const;
    const others = ['clearTimeout', 'setInterval', 'clearInterval', 'setImmediate'] as const;
    jest.useFakeTimers({ now: new Date(NOW), doNotFake: [...doNotFake, ...others] });
    try {
      const headers = { authorization: 'Bearer ended-suite' };
      const response = await job(new Request('http://localhost/api/cron', { headers }));
      expect(await response.json()).toMatchObject({ success: true });
    } finally {
      jest.useRealTimers();
    }
    const filter = { recipient_profile_id: mockStudentId, scheduled_for: NOW };
    const queued = await read('notification_queue', 'entity_id', filter);
    await fx.service.from('notification_queue').delete().match(filter);
    return queued;
  };

  it.each<[string, Parameters<typeof run>[0], Table, Row]>([
    ['lesson-reminders', lessonReminders, 'lessons', { scheduled_at: TOMORROW }],
    ['assignment-due-reminders', dueReminders, 'assignments', { due_date: '2035-06-16' }],
    ['assignment-overdue-check', overdueCheck, 'assignments', { due_date: '2035-06-13' }],
  ])('%s', async (_job, job, table, values) => {
    await seed(table, 'former teacher', values);
    const others = [await seed(table, 'teacher', values)];
    // A lesson always comes with a link; homework from an admin does not.
    if (table === 'assignments') others.push(await seed(table, 'admin', values));
    expect((await run(job)).map((row) => row.entity_id).sort()).toEqual(others.sort());
  });

  const DELETED = { deleted_at: '2026-12-24T12:00:00Z' };
  const LESSON = 'lesson_reminder_24h';
  const DUE = 'assignment_due_reminder';
  const OVERDUE = 'assignment_overdue_alert';
  const WAITING: Array<[what: string, type: string, giver: Giver, values: Row, isSent: boolean]> = [
    ['a lesson ahead', LESSON, 'teacher', {}, true],
    ['open homework', DUE, 'teacher', { status: 'in_progress' }, true],
    ['overdue homework', OVERDUE, 'teacher', { status: 'overdue' }, true],
    ["an admin's homework", DUE, 'admin', {}, true],
    ["a former teacher's lesson", LESSON, 'former teacher', {}, false],
    ["a former teacher's homework", DUE, 'former teacher', {}, false],
    ["a former teacher's overdue homework", OVERDUE, 'former teacher', {}, false],
    ['a cancelled lesson', LESSON, 'teacher', { status: 'CANCELLED' }, false],
    ['a deleted lesson', LESSON, 'teacher', DELETED, false],
    ['finished homework', DUE, 'teacher', { status: 'completed' }, false],
    ['deleted homework', OVERDUE, 'teacher', DELETED, false],
    // Not a reminder: it tells of a lesson that took place.
    ["the recap of a former teacher's lesson", 'lesson_recap', 'former teacher', {}, true],
  ];

  // A retry takes the oldest failed mails, and a shared database holds other people's.
  const FAILED = { status: 'failed', created_at: '2001-01-01T00:00:00Z' };

  it.each([
    ['in the queue', 'notification_queue', { scheduled_for: SEEDED }, 'cancelled'],
    [
      'for another attempt after a failed mail',
      'notification_log',
      { ...FAILED, recipient_email: 'x@guitarcrm.local', subject: 'RLS' },
      'skipped',
    ],
  ])('a reminder waiting %s', async (_where, table, extra, stopped) => {
    const updated_at = new Date(Date.now() - 10 * MINUTE).toISOString();
    const ids = new Map<string, string>();
    for (const [what, type, giver, values] of WAITING) {
      const isLesson = type.startsWith('lesson');
      const row = {
        notification_type: type,
        recipient_profile_id: mockStudentId,
        template_data: {},
        entity_type: isLesson ? 'lesson' : 'assignment',
        entity_id: await seed(isLesson ? 'lessons' : 'assignments', giver, values),
      };
      ids.set(what, await seedRow(fx.service, table, { ...row, ...extra, updated_at }));
    }
    mockSend.mockClear();

    if (table === 'notification_queue') {
      await drainQueue(
        fx.service,
        { recipient_profile_id: mockStudentId, scheduled_for: SEEDED },
        { isEarly: true }
      );
    } else await retryFailedNotifications();

    const after: Row = {};
    for (const [what, id] of ids) after[what] = (await read(table, 'status', { id }))[0].status;
    expect(after).toEqual(
      Object.fromEntries(WAITING.map(([what, , , , isSent]) => [what, isSent ? 'sent' : stopped]))
    );
    expect(mockSend).toHaveBeenCalledTimes(WAITING.filter(([, , , , isSent]) => isSent).length);
  });

  it('the former teacher is not told that homework was finished, until they teach again', async () => {
    const finish = async (giver: Giver) => {
      const id = await seed('assignments', giver, { status: 'in_progress' });
      const result = await updateAssignmentStatusAction(id, 'completed');
      expect(result).toEqual({ success: true, newStatus: 'completed' });
      const inbox = await read('in_app_notifications', 'profile_id', { entity_id: id });
      return inbox.map((row) => row.profile_id);
    };
    expect(await finish('former teacher')).toEqual([]);
    expect(await finish('teacher')).toEqual([fx.teacherB.id]);
    expect(await finish('admin')).toEqual([admin.id]);
    await link(fx.teacherA.id);
    expect(await finish('former teacher')).toEqual([fx.teacherA.id]);
  });
});
