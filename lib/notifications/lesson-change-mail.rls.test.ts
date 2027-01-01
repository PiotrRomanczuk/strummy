/**
 * The mail that a lesson was cancelled or moved, from the save in Strummy to the
 * mailbox, on the real database. Only SMTP is faked: nothing leaves the machine.
 */
import '@/tests/helpers/no-log-persist';

import { updateLessonAction, type LessonFormValues } from '@/app/actions/lesson-edit';
import { processQueuedNotifications } from '@/lib/services/notification-queue-processor';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

type Mail = { to: string; subject: string; html: string };
const mockMails: Mail[] = [];

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: Mail) => void mockMails.push(mail) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));
// The calendar is not what is tested, and no Google account may be reached.
jest.mock('@/lib/services/calendar-lesson-sync', () => ({
  syncLessonCreation: async () => ({ failed: false }),
  syncLessonUpdate: async () => ({ failed: false }),
}));

const MONDAY = '2035-06-11T15:00:00.000Z';
const TUESDAY = '2035-06-12T15:00:00.000Z';
const FRIDAY = '2035-06-15T15:00:00.000Z';
const PAST = '2026-01-05T12:00:00.000Z';
const CANCELLED = { scheduledAt: MONDAY, status: 'CANCELLED' } as const;
const SAVED_AT_ONCE = 10_000;

describeIfRls('mail about a changed lesson', () => {
  let fx: TwoTeacherFixture;
  let parent: Awaited<ReturnType<typeof createRlsUser>>;

  const newLesson = (values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS lesson change mail',
      scheduled_at: MONDAY,
      ...values,
    });
  const save = async (lesson: string, values: LessonFormValues) =>
    expect(await updateLessonAction(lesson, values)).toEqual({ lessonId: lesson });

  const queued = async (lesson: string) => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('id, notification_type, status, template_data, recipient_profile_id')
      .eq('entity_id', lesson)
      .order('created_at');
    if (error) throw new Error(error.message);
    return data;
  };
  const waiting = async (lesson: string) =>
    (await queued(lesson)).filter((row) => row.status === 'pending');

  /** Sends what waits for this lesson, and nothing of anybody else's. */
  async function drain(lesson: string) {
    const rows = await waiting(lesson);
    for (const { id } of rows) {
      await updateRow(fx.service, 'notification_queue', id, { priority: SAVED_AT_ONCE });
    }
    if (rows.length > 0) await processQueuedNotifications(rows.length);
  }
  const mailsTo = (user: { email: string }) => mockMails.filter((mail) => mail.to === user.email);

  const inbox = async (lesson: string) => {
    const { data } = await fx.service
      .from('in_app_notifications')
      .select('profile_id')
      .eq('entity_id', lesson);
    return (data ?? []).map((row) => row.profile_id).sort();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    parent = await createRlsUser(fx.service, 'student', `change-mail-${Date.now().toString(36)}`, {
      is_student: false,
      is_parent: true,
      is_development: false,
      locale: 'pl',
    });
    for (const { id } of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', id, { is_development: false });
    }
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      parent_id: parent.id,
      locale: 'en',
    });
    await actAs(fx.teacherA);
  }, 60_000);

  beforeEach(() => {
    mockMails.length = 0;
    process.env.STUDENT_EMAILS_ENABLED = 'true';
  });

  afterAll(async () => {
    delete process.env.STUDENT_EMAILS_ENABLED;
    await fx?.cleanup();
    if (parent) await fx.service.auth.admin.deleteUser(parent.userId);
  });

  it('a cancelled lesson: one mail each to the student and the parent, in their languages', async () => {
    const lesson = await newLesson();
    await save(lesson, CANCELLED);
    await save(lesson, CANCELLED);
    await drain(lesson);

    expect(mailsTo(fx.studentA1).map((mail) => mail.subject)).toEqual(['Lesson Cancelled']);
    expect(mailsTo(parent).map((mail) => mail.subject)).toEqual(['Lekcja odwołana']);
    expect(mailsTo(fx.studentA1)[0].html).toContain('Monday, June 11, 2035');
    expect(mailsTo(parent)[0].html).toContain('poniedziałek, 11 czerwca 2035');
    // One notice each in the app, from the trigger: the pipeline adds none.
    expect(await inbox(lesson)).toEqual([fx.studentA1.id, parent.id].sort());
  });

  it('several moves before the queue runs are one mail, from the time they know to the last', async () => {
    const lesson = await newLesson();
    await save(lesson, { scheduledAt: TUESDAY });
    await save(lesson, { scheduledAt: FRIDAY });
    await drain(lesson);

    const [mail, ...more] = mailsTo(fx.studentA1);
    expect(more).toEqual([]);
    expect(mail.html).toContain('June 11, 2035');
    expect(mail.html).toContain('June 15, 2035');
    expect(mail.html).not.toContain('June 12, 2035');
  });

  it('a second move after the first mail is news', async () => {
    const lesson = await newLesson();
    await save(lesson, { scheduledAt: TUESDAY });
    await drain(lesson);
    await save(lesson, { scheduledAt: FRIDAY });
    await drain(lesson);
    expect(mailsTo(fx.studentA1)).toHaveLength(2);
  });

  it('a lesson put back where it was before the queue runs is no news', async () => {
    const lesson = await newLesson();
    await save(lesson, { scheduledAt: TUESDAY });
    await save(lesson, { scheduledAt: MONDAY });
    expect(await waiting(lesson)).toEqual([]);
    await save(lesson, CANCELLED);
    await save(lesson, { scheduledAt: MONDAY, status: 'SCHEDULED' });
    expect(await waiting(lesson)).toEqual([]);
  });

  it('a lesson planned again after the mail that it was cancelled: both are told', async () => {
    const lesson = await newLesson();
    await save(lesson, CANCELLED);
    await drain(lesson);
    mockMails.length = 0;
    await save(lesson, { scheduledAt: MONDAY, status: 'SCHEDULED' });
    await drain(lesson);

    expect(mailsTo(fx.studentA1).map((mail) => mail.subject)).toEqual([
      'Lesson Takes Place After All',
    ]);
    expect(mailsTo(parent).map((mail) => mail.subject)).toEqual(['Lekcja jednak się odbędzie']);
  });

  it('a lesson put back while the mail about the move is being sent is news', async () => {
    const lesson = await newLesson();
    await save(lesson, { scheduledAt: TUESDAY });
    const [sending] = await waiting(lesson);
    await updateRow(fx.service, 'notification_queue', sending.id, {
      claimed_at: new Date().toISOString(),
    });
    await save(lesson, { scheduledAt: MONDAY });

    const [correction, ...more] = await waiting(lesson);
    expect(more).toEqual([]);
    expect(correction.id).not.toBe(sending.id);
    await drain(lesson);
    const [mail] = mailsTo(fx.studentA1);
    expect(mail.subject).toBe('Lesson Rescheduled');
    expect(mail.html).toContain('June 12, 2035');
    expect(mail.html).toContain('June 11, 2035');
  });

  it('a mail that is no longer true when its turn comes is not sent', async () => {
    const lesson = await newLesson();
    await save(lesson, CANCELLED);
    await updateRow(fx.service, 'lessons', lesson, { status: 'SCHEDULED' });
    await drain(lesson);
    expect(mockMails).toEqual([]);
    expect((await queued(lesson)).map((row) => row.status)).toEqual(['cancelled']);
  });

  it('a past lesson, or a save that changes neither time nor status, queues nothing', async () => {
    const past = await newLesson({ scheduled_at: PAST });
    await save(past, { scheduledAt: PAST, status: 'CANCELLED' });
    const renamed = await newLesson();
    await save(renamed, { scheduledAt: MONDAY, title: 'Renamed' });
    expect([...(await queued(past)), ...(await queued(renamed))]).toEqual([]);
  });

  it('nothing is queued while student mail is switched off', async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'false';
    const lesson = await newLesson();
    await save(lesson, CANCELLED);
    expect(await queued(lesson)).toEqual([]);
  });

  it('nothing is sent when student mail is switched off after the save', async () => {
    const lesson = await newLesson();
    await save(lesson, CANCELLED);
    process.env.STUDENT_EMAILS_ENABLED = 'false';
    await drain(lesson);
    expect(mockMails).toEqual([]);
  });

  it('each person is asked: a student who switched the type off gets none, the parent still does', async () => {
    const preference = (enabled: boolean) =>
      fx.service
        .from('notification_preferences')
        .upsert(
          { profile_id: fx.studentA1.id, notification_type: 'lesson_rescheduled', enabled },
          { onConflict: 'profile_id,notification_type' }
        );
    expect((await preference(false)).error).toBeNull();
    const lesson = await newLesson();
    await save(lesson, { scheduledAt: TUESDAY });
    await drain(lesson);
    expect((await preference(true)).error).toBeNull();

    expect(mailsTo(fx.studentA1)).toEqual([]);
    expect(mailsTo(parent)).toHaveLength(1);
  });

  it('changes that do not come from the lesson form (imports, bulk) queue no mail', async () => {
    const lesson = await newLesson();
    await updateRow(fx.service, 'lessons', lesson, { scheduled_at: TUESDAY });
    expect(await queued(lesson)).toEqual([]);
  });
});
