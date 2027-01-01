/**
 * Who gets a mail and who gets an in-app notification, on the real database.
 *
 * lib/email/recipient.ts decides both because of WHO the recipient is:
 * `withheldReason()` stops everything, `undeliverableReason()` stops the mail.
 * PEOPLE lists every kind of recipient with what they get, and each goes through
 * every way out of the pipeline: the reminder jobs with the queue drain, a direct
 * send, and the retry of a failed mail. To change a rule: a condition there, its
 * column in the selects that feed it, and the row here.
 *
 * Only SMTP is faked. The jobs read every student in the database, so what they
 * would queue for somebody else is dropped, and only this suite's rows are
 * drained and retried.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import { GET as assignmentsDue } from '@/app/api/cron/assignment-due-reminders/route';
import { GET as assignmentsOverdue } from '@/app/api/cron/assignment-overdue-check/route';
import { GET as lessonReminders } from '@/app/api/cron/lesson-reminders/route';
import { GET as weeklyDigest } from '@/app/api/cron/weekly-digest/route';
import {
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  updateRow,
} from '@/lib/testing/rls';
import { reminderWindow } from '@/lib/notifications/reminder-window';
import {
  processQueuedNotifications,
  retryFailedNotifications,
} from './notification-queue-processor';
import { sendNotification } from './notification-service';

type Mail = { to: string; subject: string };
const mockMails: Mail[] = [];
const mockOurs = new Set<string>();

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: Mail) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

jest.mock('@/lib/notifications/queue-notification', () => {
  const real = jest.requireActual('@/lib/notifications/queue-notification');
  return {
    ...real,
    // Top priority, so that the drain below claims exactly these rows.
    queueNotification: async (params: { recipientUserId: string }) =>
      mockOurs.has(params.recipientUserId)
        ? real.queueNotification({ ...params, priority: 10_000 })
        : { success: true, skipped: true },
  };
});

jest.mock('@/lib/email/retry-handler', () => {
  const real = jest.requireActual('@/lib/email/retry-handler');
  type Row = { recipient_profile_id: string };
  return {
    ...real,
    getRetryableNotifications: async () =>
      (await real.getRetryableNotifications(1000)).filter((row: Row) =>
        mockOurs.has(row.recipient_profile_id)
      ),
    processDeadLetterQueue: async () => 0,
  };
});

type Person = {
  name: string;
  gets: 'mail and in-app' | 'in-app only' | 'nothing';
  /** What notification_log says about a stopped mail. */
  reason?: RegExp;
  /** A student the teacher added, without an account of their own. */
  isShadow?: boolean;
  profile?: Record<string, unknown>;
};

const DAY = 24 * 60 * 60 * 1000;
const tag = `who-${Date.now().toString(36)}`;
const OPEN = 'a student with an account';
const SWITCHED_OFF = 'a student who switched every type off';
const CLOSED = /^skipped_closed/;
// Each state on its own, so that neither rule can hide behind the other.
const deactivated = { is_active: false };
const deleted = { deleted_at: new Date().toISOString() };

const PEOPLE: Person[] = [
  { name: OPEN, gets: 'mail and in-app' },
  {
    name: 'an invited student without an account',
    gets: 'mail and in-app',
    isShadow: true,
    profile: { invite_email: `rls-invited-${tag}@guitarcrm.local` },
  },
  // Today's behaviour: `student_status` is not looked at (new profiles start as archived).
  {
    name: 'an archived student',
    gets: 'mail and in-app',
    profile: { student_status: 'archived' },
  },
  { name: 'a deactivated student', gets: 'nothing', reason: CLOSED, profile: deactivated },
  { name: 'a deleted student', gets: 'nothing', reason: CLOSED, profile: deleted },
  { name: SWITCHED_OFF, gets: 'nothing', reason: /^User preference disabled/ },
  {
    name: 'a demo student',
    gets: 'in-app only',
    reason: /^skipped_demo/,
    profile: { is_development: true },
  },
  {
    name: 'a student who was never invited',
    gets: 'in-app only',
    reason: /^skipped_shadow/,
    isShadow: true,
  },
  {
    name: 'a student with a placeholder address',
    gets: 'in-app only',
    reason: /^skipped_shadow/,
    profile: { email: `shadow_${randomUUID()}@placeholder.com` },
  },
];

const JOBS = [lessonReminders, assignmentsDue, assignmentsOverdue, weeklyDigest];
const JOB_TYPES = [
  'assignment_due_reminder',
  'assignment_overdue_alert',
  'lesson_reminder_24h',
  'weekly_progress_digest',
];

describeIfRls('who gets a notification', () => {
  const db = createServiceClient();
  const people = new Map<string, { id: string; address: string }>();
  const accounts: string[] = [];
  const shadows: string[] = [];

  const idOf = (name: string) => people.get(name)!.id;

  /** Everything that left for one person since the last {@link forget}. */
  async function received({ id, address }: { id: string; address: string }) {
    const [log, inbox] = await Promise.all([
      db.from('notification_log').select('*').eq('recipient_profile_id', id),
      db.from('in_app_notifications').select('notification_type').eq('profile_id', id),
    ]);
    if (log.error ?? inbox.error) throw new Error((log.error ?? inbox.error)!.message);
    return {
      mails: mockMails.filter((mail) => mail.to === address).length,
      inApp: inbox.data!.map((row) => row.notification_type as string).sort(),
      log: log.data!.map((row) => `${row.status}: ${row.error_message ?? ''}`),
    };
  }

  async function forget() {
    mockMails.length = 0;
    const ids = [...mockOurs];
    for (const [table, owner] of [
      ['notification_queue', 'recipient_profile_id'],
      ['notification_log', 'recipient_profile_id'],
      ['in_app_notifications', 'profile_id'],
    ]) {
      const { error } = await db.from(table).delete().in(owner, ids);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  }

  async function account(label: string, profile = {}) {
    const base = { is_development: false, student_status: 'active' };
    const overrides: Record<string, unknown> = { ...base, ...profile };
    const user = await createRlsUser(db, 'student', `${label}-${tag}`, overrides);
    accounts.push(user.userId);
    mockOurs.add(user.id);
    return { id: user.id, address: (overrides.email as string) ?? user.email };
  }

  async function shadow(label: string, profile: Record<string, unknown> = {}) {
    // Added with a real address in `email`: a shadow is mailed only once invited (ADR-0002).
    const email = `rls-shadow-${label}-${tag}@guitarcrm.local`;
    const row = { full_name: 'RLS shadow', is_student: true, is_shadow: true, email, ...profile };
    const id = await seedRow(db, 'profiles', row);
    shadows.push(id);
    mockOurs.add(id);
    return { id, address: (profile.invite_email as string) ?? email };
  }

  /**
   * A lesson and homework inside the reminder windows, homework due yesterday, the
   * digest on. The windows move at 06:00 UTC, not at midnight, so a fixed number of
   * hours ahead falls out of them for part of the day.
   */
  async function givePlans(teacherId: string, studentId: string) {
    const pair = { teacher_id: teacherId, student_id: studentId };
    const now = new Date();
    const lesson = new Date(reminderWindow(now).end.getTime() - DAY / 4);
    await seedRow(db, 'lessons', { ...pair, title: 'Soon', scheduled_at: lesson.toISOString() });
    for (const due of [reminderWindow(now, 48).start, new Date(now.getTime() - DAY)]) {
      const homework = { ...pair, title: 'Homework', due_date: due.toISOString().slice(0, 10) };
      await seedRow(db, 'assignments', homework);
    }
    await setPreference(studentId, 'weekly_progress_digest', { enabled: true });
  }

  async function setPreference(id: string, type: string, values: Record<string, unknown>) {
    const { data, error } = await db
      .from('notification_preferences')
      .update(values)
      .match({ profile_id: id, notification_type: type })
      .select('id');
    if (error || data.length !== 1) throw new Error(`preference ${type}: ${error?.message}`);
  }

  async function runJobs() {
    const headers = { authorization: 'Bearer who-secret' };
    for (const job of JOBS) {
      const response = await job(new Request('http://localhost/api/cron', { headers }));
      expect(await response.json()).toMatchObject({ success: true, failed: 0 });
    }
    await processQueuedNotifications(PEOPLE.length * JOBS.length);
  }

  beforeAll(async () => {
    process.env.CRON_SECRET = 'who-secret';
    actAsAnonymous(); // points the app's own clients at this stack
    const teacher = await createRlsUser(db, 'teacher', `t-${tag}`);
    accounts.push(teacher.userId);
    for (const [index, { name, isShadow, profile }] of PEOPLE.entries()) {
      const add = isShadow ? shadow : account;
      people.set(name, await add(`p${index}`, profile));
      await givePlans(teacher.id, idOf(name));
    }
    const { error } = await db
      .from('notification_preferences')
      .update({ enabled: false })
      .eq('profile_id', idOf(SWITCHED_OFF));
    if (error) throw new Error(`switches: ${error.message}`);
  }, 60_000);

  beforeEach(() => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
  });

  afterAll(async () => {
    delete process.env.STUDENT_EMAILS_ENABLED;
    const failures: string[] = [];
    const { error } = await db.from('profiles').delete().in('id', shadows);
    if (error) failures.push(`shadows: ${error.message}`);
    for (const userId of accounts) {
      const { error: userError } = await db.auth.admin.deleteUser(userId);
      if (userError) failures.push(`${userId}: ${userError.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  describe.each(['on', 'off'])('the reminder jobs with student mail %s', (mail) => {
    beforeAll(async () => {
      process.env.STUDENT_EMAILS_ENABLED = mail === 'on' ? 'true' : 'false';
      await forget();
      await runJobs();
    }, 60_000);

    it.each(PEOPLE)('$name gets $gets', async ({ name, gets, reason }) => {
      const { mails, inApp, log } = await received(people.get(name)!);
      expect(mails).toBe(mail === 'on' && gets === 'mail and in-app' ? JOBS.length : 0);
      expect(inApp).toEqual(mail === 'off' && gets !== 'nothing' ? JOB_TYPES : []);
      if (mail === 'on' && gets === 'in-app only') {
        expect(log).toHaveLength(JOBS.length);
        for (const line of log) expect(line.replace('skipped: ', '')).toMatch(reason!);
      }
    });

    it('leaves nothing pending, so nothing is tried again', async () => {
      const { data } = await db
        .from('notification_queue')
        .select('status')
        .in('recipient_profile_id', [...mockOurs])
        .eq('status', 'pending');
      expect(data).toEqual([]);
    });
  });

  it.each(PEOPLE)('a direct send: $name gets $gets', async ({ name, gets, reason }) => {
    await forget();
    await setPreference(idOf(name), 'milestone_reached', { delivery_channel: 'both' });

    await sendNotification({
      type: 'milestone_reached',
      recipientUserId: idOf(name),
      templateData: { milestone: '10 lessons' },
    });

    const { mails, inApp, log } = await received(people.get(name)!);
    expect(mails).toBe(gets === 'mail and in-app' ? 1 : 0);
    expect(inApp).toEqual(gets === 'nothing' ? [] : ['milestone_reached']);
    if (gets === 'in-app only') expect(log[0].replace('skipped: ', '')).toMatch(reason!);
  });

  it.each(['on', 'off'])('student mail %s: who a failed mail is retried to', async (mail) => {
    process.env.STUDENT_EMAILS_ENABLED = mail === 'on' ? 'true' : 'false';
    await forget();
    const failedAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    for (const { name } of PEOPLE) {
      await seedRow(db, 'notification_log', {
        notification_type: 'milestone_reached',
        recipient_profile_id: idOf(name),
        recipient_email: people.get(name)!.address,
        subject: 'Milestone',
        template_data: { milestone: '10 lessons' },
        status: 'failed',
        // A run retries the 50 oldest; the shared stack holds failed rows of other runs.
        created_at: '2020-01-01T00:00:00Z',
        updated_at: failedAt,
      });
    }

    await retryFailedNotifications();

    for (const { name, gets, reason } of PEOPLE) {
      const { mails, log } = await received(people.get(name)!);
      const isOpen = gets === 'mail and in-app';
      expect({ name, mails }).toEqual({ name, mails: isOpen && mail === 'on' ? 1 : 0 });
      if (isOpen)
        expect(log).toEqual([mail === 'on' ? 'sent: ' : 'failed: Student emails disabled']);
      else expect(log[0].replace('skipped: ', '')).toMatch(reason!);
    }
  });

  describe('an account closed after the notification was queued', () => {
    it.each([
      ['deactivated', deactivated],
      ['deleted', deleted],
    ])('%s: the drain sends nothing and closes the row', async (_how, closing) => {
      await forget();
      const student = people.get(OPEN)!;
      await setPreference(student.id, 'milestone_reached', { delivery_channel: 'both' });
      const queued = await seedRow(db, 'notification_queue', {
        notification_type: 'milestone_reached',
        recipient_profile_id: student.id,
        template_data: { milestone: '10 lessons' },
        priority: 10_000,
      });

      await updateRow(db, 'profiles', student.id, closing);
      try {
        await processQueuedNotifications(1);
      } finally {
        await updateRow(db, 'profiles', student.id, { is_active: true, deleted_at: null });
      }

      expect(await received(student)).toEqual({ mails: 0, inApp: [], log: [] });
      const { data } = await db.from('notification_queue').select('status').eq('id', queued);
      expect(data).toEqual([{ status: 'skipped' }]);
    });
  });

  describe("a parent's copy", () => {
    let parent: { id: string; address: string };
    const cancelLesson = () =>
      sendNotification({
        type: 'lesson_cancelled',
        recipientUserId: idOf(OPEN),
        templateData: { lessonDate: 'Monday' },
      });

    beforeAll(async () => {
      parent = await account('parent', { is_student: false, is_parent: true });
      await updateRow(db, 'profiles', idOf(OPEN), { parent_id: parent.id });
    });
    beforeEach(forget);

    it.each([
      ['both accounts are open', {}, {}, 1, 1],
      ['the child was deactivated', deactivated, {}, 0, 0],
      ['the child was deleted', deleted, {}, 0, 0],
      ['the parent was deactivated', {}, deactivated, 1, 0],
    ])('%s', async (_case, childState, parentState, childMails, parentMails) => {
      const open = { is_active: true, deleted_at: null };
      await updateRow(db, 'profiles', idOf(OPEN), { ...open, ...childState });
      await updateRow(db, 'profiles', parent.id, { ...open, ...parentState });
      try {
        await cancelLesson();
      } finally {
        await updateRow(db, 'profiles', idOf(OPEN), open);
      }
      expect((await received(people.get(OPEN)!)).mails).toBe(childMails);
      expect((await received(parent)).mails).toBe(parentMails);
    });
  });
});
