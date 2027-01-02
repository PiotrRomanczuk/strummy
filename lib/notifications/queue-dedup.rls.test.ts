/**
 * When is a second notification about the same thing a repetition (cancelled), and
 * when is it news? On the real database, only SMTP faked, with student mail on and off.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAsAnonymous,
  createServiceClient,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { drainQueue } from '@/lib/testing/rls/drain-queue';
import type { NotificationType } from '@/types/notifications';

const mockMails: { to: string }[] = [];

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: { to: string }) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

type Data = Record<string, unknown>;

const lesson = (scheduledAt: string, lessonDate: string, lessonTime: string) => ({
  scheduledAt,
  lessonDate,
  lessonTime,
});
const monday = lesson('2035-06-11T15:00:00.000Z', 'Monday, June 11, 2035', '5:00 PM');
const inPolish = { ...monday, lessonDate: 'poniedziałek, 11 czerwca 2035', lessonTime: '17:00' };
const otherDay = lesson('2035-06-13T15:00:00.000Z', 'Wednesday, June 13, 2035', '5:00 PM');
const otherHour = lesson('2035-06-11T17:00:00.000Z', 'Monday, June 11, 2035', '7:00 PM');
const older = { lessonDate: monday.lessonDate, lessonTime: monday.lessonTime };
const due11 = { dueOn: '2035-06-11', assignmentTitle: 'Scales' };
const due18 = { ...due11, dueOn: '2035-06-18' };
const week10 = { weekEndsOn: '2035-06-10' };
const week17 = { weekEndsOn: '2035-06-17' };
const twoWeeks = { expiresOn: '2035-06-25', stage: 'first' };
const threeDays = { ...twoWeeks, stage: 'last' };
const extended = { ...twoWeeks, expiresOn: '2035-07-25' };

const REPEATS: [what: string, type: NotificationType, first: Data, second: Data, told: 1 | 2][] = [
  ['a reminder of the same lesson', 'lesson_reminder_24h', monday, monday, 1],
  ['the same lesson, now in Polish', 'lesson_reminder_24h', monday, inPolish, 1],
  ['a lesson moved to another day', 'lesson_reminder_24h', monday, otherDay, 2],
  ['a lesson moved to another hour', 'lesson_reminder_24h', monday, otherHour, 2],
  ['a first row without the exact time', 'lesson_reminder_24h', older, monday, 1],
  ['such a row, and the lesson moved since', 'lesson_reminder_24h', older, otherHour, 2],
  ['homework due on the same day', 'assignment_due_reminder', due11, due11, 1],
  ['homework postponed', 'assignment_due_reminder', due11, due18, 2],
  ['homework overdue since the same day', 'assignment_overdue_alert', due11, due11, 1],
  ['homework postponed and overdue again', 'assignment_overdue_alert', due11, due18, 2],
  ['the digest of the same week', 'weekly_progress_digest', week10, week10, 1],
  ['the digest of the next week', 'weekly_progress_digest', week10, week17, 2],
  ['a first digest without its week', 'weekly_progress_digest', {}, week17, 2],
  ['a package near its end, the same notice', 'package_expiring', twoWeeks, twoWeeks, 1],
  ['a package three days before its end', 'package_expiring', twoWeeks, threeDays, 2],
  ['a package whose last day moved', 'package_expiring', twoWeeks, extended, 2],
  ['a second recap of one lesson', 'lesson_recap', { lessonDate: 'x' }, { lessonDate: 'y' }, 1],
  ['the same new homework', 'assignment_created', due11, due18, 1],
];

describeIfRls('repeated notifications', () => {
  const db = createServiceClient();
  let fx: TwoTeacherFixture;
  let student: SeededUser;
  let other: SeededUser;

  /**
   * What a notification is about. A reminder goes out only while its lesson,
   * homework or package is open, so those get a real one; the rest only need an id.
   */
  async function subjectOf(type: NotificationType) {
    const pair = { teacher_id: fx.teacherA.id, student_id: student.id };
    if (type === 'lesson_reminder_24h') {
      return seedRow(db, 'lessons', { ...pair, scheduled_at: monday.scheduledAt });
    }
    if (type === 'assignment_due_reminder' || type === 'assignment_overdue_alert') {
      return seedRow(db, 'assignments', { ...pair, title: 'RLS dedup', due_date: due11.dueOn });
    }
    if (type === 'package_expiring') {
      return seedRow(db, 'package_purchases', {
        ...pair,
        description: 'RLS dedup',
        lesson_count: 4,
        amount_cents: 0,
        status: 'paid',
        paid_at: '2035-06-01T10:00:00Z',
        payment_method: 'transfer',
        expires_on: twoWeeks.expiresOn,
      });
    }
    return randomUUID();
  }

  /** Queues one notification, runs the queue for it and says how its row ended. */
  async function deliver(type: NotificationType, data: Data, entity: string, to = student) {
    const id = await seedRow(db, 'notification_queue', {
      notification_type: type,
      recipient_profile_id: to.id,
      template_data: { studentName: 'RLS', ...data },
      entity_type: 'lesson',
      entity_id: entity,
      scheduled_for: '2035-06-01T06:00:00Z', // not due: no other drain takes it while ours waits
    });
    await drainQueue(db, { id }, { isEarly: true });
    const { data: row, error } = await db
      .from('notification_queue')
      .select('status')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return row.status as string;
  }

  /** What reached one person about one thing: mails and in-app rows. */
  async function received(entity: string, to = student) {
    const { data, error } = await db
      .from('in_app_notifications')
      .select('id')
      .match({ profile_id: to.id, entity_id: entity });
    if (error) throw new Error(error.message);
    return data.length + mockMails.filter((mail) => mail.to === to.email).length;
  }

  beforeAll(async () => {
    actAsAnonymous(); // points the app's own clients at this stack
    fx = await seedTwoTeachers();
    [student, other] = [fx.studentA1, fx.studentB1];
    for (const { id } of [student, other]) {
      await updateRow(db, 'profiles', id, { is_development: false });
    }
    const { error } = await db
      .from('notification_preferences')
      .update({ enabled: true })
      .eq('notification_type', 'weekly_progress_digest')
      .in('profile_id', [student.id, other.id]);
    if (error) throw new Error(error.message);
  }, 60_000);

  beforeEach(() => {
    mockMails.length = 0;
  });

  afterAll(async () => {
    delete process.env.STUDENT_EMAILS_ENABLED;
    if (fx) await db.from('package_purchases').delete().eq('teacher_id', fx.teacherA.id);
    await fx?.cleanup();
  });

  describe.each([
    ['by mail', 'true'],
    ['in the app only', 'false'],
  ])('delivered %s', (_channel, studentMail) => {
    beforeEach(() => {
      process.env.STUDENT_EMAILS_ENABLED = studentMail;
    });

    it.each(REPEATS)('%s', async (_what, type, first, second, told) => {
      const entity = await subjectOf(type);
      expect(await deliver(type, first, entity)).toBe('sent');
      expect(await deliver(type, second, entity)).toBe(told === 1 ? 'cancelled' : 'sent');
      expect(await received(entity)).toBe(told);
    });

    it('another notification about the same lesson is news', async () => {
      const entity = await subjectOf('lesson_reminder_24h');
      expect(await deliver('lesson_reminder_24h', monday, entity)).toBe('sent');
      expect(await deliver('lesson_recap', monday, entity)).toBe('sent');
    });

    it('homework given to a second student is news to them', async () => {
      const entity = randomUUID();
      expect(await deliver('assignment_created', due11, entity)).toBe('sent');
      expect(await deliver('assignment_created', due11, entity, other)).toBe('sent');
      expect(await received(entity, other)).toBe(1);
    });

    const recapOf = (entity: string) => ({
      notification_type: 'lesson_recap',
      recipient_profile_id: student.id,
      template_data: {},
      entity_type: 'lesson',
      entity_id: entity,
    });

    it.each(['failed', 'cancelled', 'skipped'])(
      'an attempt that ended %s does not count',
      async (status) => {
        const entity = randomUUID();
        await seedRow(db, 'notification_queue', { ...recapOf(entity), status });
        expect(await deliver('lesson_recap', {}, entity)).toBe('sent');
        expect(await received(entity)).toBe(1);
      }
    );

    it('a recap the teacher sent by hand is not followed by the automatic one', async () => {
      const entity = randomUUID();
      const byHand = { recipient_email: student.email, subject: 'Recap', status: 'sent' };
      await seedRow(db, 'notification_log', { ...recapOf(entity), ...byHand });
      expect(await deliver('lesson_recap', {}, entity)).toBe('cancelled');
      expect(await received(entity)).toBe(0);
    });
  });
});
