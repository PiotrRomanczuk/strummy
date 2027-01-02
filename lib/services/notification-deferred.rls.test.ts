/**
 * A notification put off because a preference could not be read, from the
 * attempt to the queue drain, on the real database: it stays queued, nobody
 * calls it sent, and the drain delivers it to the inbox as well as by mail.
 *
 * Faked: SMTP, and the failing preference read of one chosen person, which a
 * working database does not produce. Only this suite's rows are drained.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { drainQueue } from '@/lib/testing/rls/drain-queue';
import { notifyTeacherOfCompletion } from './assignment-completion-notifier';
import { sendLessonSummary } from './lesson-summary';

const mockMailedTo: string[] = [];
const unreadable = new Set<string | undefined>();

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: async (mail: { to: string }) => void mockMailedTo.push(mail.to) },
  isSmtpConfigured: () => true,
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
}));

/** The database's own answer to a query it had to give up on, for the chosen people only. */
const realFetch = globalThis.fetch;
const fetchWithTimeouts: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const profileId = url.searchParams.get('profile_id')?.replace('eq.', '');
  if (!url.pathname.endsWith('/notification_preferences') || !unreadable.has(profileId)) {
    return realFetch(input, init);
  }
  return Response.json({ code: '57014', message: 'statement timeout' }, { status: 500 });
};

const TEXT = 'Zwrotka idzie coraz równiej.';

describeIfRls('a notification put off until its preference can be read', () => {
  let fx: TwoTeacherFixture;
  let parent: SeededUser;
  let childId: string;
  const env = { ...process.env };

  const seedLesson = (studentId: string) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: studentId,
      scheduled_at: '2030-05-20T16:00:00.000Z',
      status: 'SCHEDULED',
    });
  const queueOf = async (entityId: string) => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('id, recipient_profile_id, status')
      .eq('entity_id', entityId);
    if (error) throw new Error(`queue read failed: ${error.message}`);
    return Object.fromEntries(data.map((row) => [row.recipient_profile_id, row]));
  };
  const inboxOf = async (profileId: string, entityId: string) => {
    const { data, error } = await fx.service
      .from('in_app_notifications')
      .select('notification_type')
      .match({ profile_id: profileId, entity_id: entityId });
    if (error) throw new Error(`inbox read failed: ${error.message}`);
    return data.map((row) => row.notification_type);
  };
  const drain = async (id: string) =>
    expect(await drainQueue(fx.service, { id })).toEqual({ processed: 1, failed: 0 });

  beforeAll(async () => {
    globalThis.fetch = fetchWithTimeouts;
    actAsAnonymous(); // points the app's own clients at this stack
    fx = await seedTwoTeachers();
    const open = { is_development: false };
    const tag = `deferred-${Date.now().toString(36)}`;
    parent = await createRlsUser(fx.service, 'student', tag, {
      ...open,
      is_student: false,
      is_parent: true,
    });
    await updateRow(fx.service, 'profiles', fx.teacherA.id, open);
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { ...open, parent_id: parent.id });
    childId = await seedRow(fx.service, 'profiles', {
      full_name: `RLS child ${tag}`,
      is_student: true,
      is_shadow: true,
      parent_id: parent.id,
    });
  }, 60_000);

  beforeEach(() => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    mockMailedTo.length = 0;
    unreadable.clear();
  });

  // Queue rows, inbox rows and the log go with the profiles.
  afterAll(async () => {
    process.env = env;
    globalThis.fetch = realFetch;
    if (!fx) return;
    if (childId) {
      await fx.service.from('lessons').delete().eq('student_id', childId);
      await fx.service.from('profiles').delete().eq('id', childId);
    }
    if (parent) await fx.service.auth.admin.deleteUser(parent.userId);
    await fx.cleanup();
  });

  it("keeps the parent's recap queued while the student's generic one is replaced", async () => {
    const lessonId = await seedLesson(fx.studentA1.id);
    await updateRow(fx.service, 'lessons', lessonId, { status: 'COMPLETED', summary: TEXT });
    unreadable.add(parent.id);

    expect(await sendLessonSummary(fx.service, lessonId)).toMatchObject({ ok: true, sent: true });

    expect(mockMailedTo).toEqual([fx.studentA1.email]);
    const queue = await queueOf(lessonId);
    expect(queue[fx.studentA1.id].status).toBe('cancelled');
    expect(queue[parent.id].status).toBe('pending');

    unreadable.clear();
    await drain(queue[parent.id].id);

    expect(mockMailedTo).toEqual([fx.studentA1.email, parent.email]);
    expect(await inboxOf(parent.id, lessonId)).toEqual(['lesson_recap']);
    expect((await queueOf(lessonId))[parent.id].status).toBe('sent');
  });

  it('does not say "sent" when the only copy, a parent\'s, is still queued', async () => {
    const lessonId = await seedLesson(childId);
    await updateRow(fx.service, 'lessons', lessonId, { summary: TEXT });
    unreadable.add(parent.id);

    expect(await sendLessonSummary(fx.service, lessonId)).toMatchObject({ ok: true, sent: false });

    expect(mockMailedTo).toEqual([]);
    expect((await queueOf(lessonId))[parent.id].status).toBe('pending');
    const { data } = await fx.service
      .from('lessons')
      .select('summary_sent_at')
      .eq('id', lessonId)
      .single();
    expect(data).toEqual({ summary_sent_at: null });
  });

  it('a completion notice that went out at once is not queued as well', async () => {
    const id = randomUUID(); // only passed on, never looked up
    const assignment = { id, title: 'Scales', student_id: fx.studentA1.id };
    await notifyTeacherOfCompletion({ ...assignment, teacher_id: fx.teacherA.id });

    expect(await inboxOf(fx.teacherA.id, id)).toEqual(['assignment_completed']);
    expect(mockMailedTo).toEqual([fx.teacherA.email]);
    expect(await queueOf(id)).toEqual({});
  });

  it("puts a teacher's deferred completion notice in the inbox, not only in a mail", async () => {
    const id = fx.lessonA.id; // only passed on, never looked up
    const assignment = { id, title: 'Scales', student_id: fx.studentA1.id };
    unreadable.add(fx.teacherA.id);
    await notifyTeacherOfCompletion({ ...assignment, teacher_id: fx.teacherA.id });
    expect(await inboxOf(fx.teacherA.id, id)).toEqual([]);

    unreadable.clear();
    await drain((await queueOf(id))[fx.teacherA.id].id);

    expect(await inboxOf(fx.teacherA.id, id)).toEqual(['assignment_completed']);
    expect(mockMailedTo).toEqual([fx.teacherA.email]);
  });
});
