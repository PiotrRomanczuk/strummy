/**
 * The message a teacher sends after a lesson (the "Podsumowanie lekcji" card):
 * the real server actions under real sessions. Who gets the mail and the inbox
 * row, when, what it says, what replaces what, and who may not send one.
 *
 * Only what leaves the app is faked: the SMTP transport and the AI model. The
 * lesson, the queued recap, the preferences and the delivery log are real rows.
 *
 * @see app/dashboard/lessons/lesson-summary-actions.ts, lib/services/lesson-summary.ts
 */
import { generateTextOutput } from '@/lib/ai/providers/text-output';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import transporter from '@/lib/email/smtp-client';
import { getLessonDetail } from '@/lib/services/lesson-detail-queries';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import {
  generateLessonSummaryAction,
  saveLessonSummaryAction,
  sendLessonSummaryAction,
} from './lesson-summary-actions';

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: jest.fn() },
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'reply@example.com',
  isSmtpConfigured: () => true,
}));
jest.mock('@/lib/ai/providers/text-output', () => ({ generateTextOutput: jest.fn() }));

const sendMail = transporter.sendMail as jest.Mock;
const askModel = generateTextOutput as jest.Mock;

type Login = Awaited<ReturnType<typeof createRlsUser>>;
const MESSAGE = 'Cześć Żaneta,\n\nzwrotka idzie coraz równiej.\n\nPiotr';

describeIfRls('post-lesson message actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  let demoTeacher: Login;
  let lessonId: string;
  const env = { ...process.env };

  const seedLesson = (values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'Zmiany akordów',
      // 18:00 on 20 May in Warsaw.
      scheduled_at: '2030-05-20T16:00:00.000Z',
      ...values,
    });
  /** What the student was sent, and when. */
  const lessonRow = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('summary, summary_sent_at')
      .eq('id', lessonId)
      .single();
    if (error) throw new Error(`lesson read failed: ${error.message}`);
    return data;
  };
  /** The teacher's unsent text, or null. */
  const draft = async (): Promise<string | null> => {
    const { data, error } = await fx.service
      .from('lesson_summary_drafts')
      .select('body')
      .eq('lesson_id', lessonId)
      .maybeSingle();
    if (error) throw new Error(`draft read failed: ${error.message}`);
    return data?.body ?? null;
  };
  const NOTHING_SENT = { summary: null, summary_sent_at: null };
  /** Rows of a notification table about the lesson of this test. */
  const about = async (table: string, columns: string) => {
    const { data, error } = await fx.service.from(table).select(columns).eq('entity_id', lessonId);
    if (error) throw new Error(`${table} read failed: ${error.message}`);
    return data as unknown as Record<string, unknown>[];
  };
  const mailedTo = () => sendMail.mock.calls.map(([mail]) => mail.to).sort();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default: no mail, and the guard blocks their writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      full_name: 'Żaneta Łęcka',
      first_name: 'Żaneta',
    });
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    admin = await createRlsUser(fx.service, 'admin', `summary-${tag}`, { is_development: false });
    demoTeacher = await createRlsUser(fx.service, 'teacher', `summary-demo-${tag}`);
  }, 60_000);

  // Lessons, inbox rows, the delivery log and the queue go with the accounts.
  afterAll(async () => {
    process.env = env;
    if (!fx) return;
    for (const user of [admin, demoTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx.cleanup();
  });

  beforeEach(async () => {
    process.env.STUDENT_EMAILS_ENABLED = 'true';
    delete process.env.STUDENT_EMAIL_TYPES;
    sendMail.mockResolvedValue({ messageId: 'test' });
    lessonId = await seedLesson();
    await actAs(fx.teacherA);
  });

  describe('sending', () => {
    it('mails the student, leaves an inbox row and replaces the recap queued on completion', async () => {
      await updateRow(fx.service, 'lessons', lessonId, { status: 'COMPLETED' });
      expect(await about('notification_queue', 'notification_type, status')).toEqual([
        { notification_type: 'lesson_recap', status: 'pending' },
      ]);

      await expect(sendLessonSummaryAction(lessonId, `  ${MESSAGE}\n`)).resolves.toEqual({
        success: true,
        summary: MESSAGE,
        sent: true,
      });

      expect(sendMail).toHaveBeenCalledTimes(1);
      const [mail] = sendMail.mock.calls[0];
      expect(mail).toMatchObject({
        to: fx.studentA1.email,
        subject: 'Podsumowanie lekcji: Zmiany akordów',
      });
      expect(mail.html).toContain(MESSAGE);
      expect(mail.html).toContain(`/dashboard/lessons/${lessonId}`);
      expect(await lessonRow()).toEqual({ summary: MESSAGE, summary_sent_at: expect.any(String) });
      expect(await draft()).toBeNull();
      expect(await about('in_app_notifications', 'profile_id, body, action_url')).toEqual([
        {
          profile_id: fx.studentA1.id,
          body: 'Wiadomość od nauczyciela po lekcji z 20 maja',
          action_url: `/dashboard/lessons/${lessonId}`,
        },
      ]);
      expect(await about('notification_log', 'recipient_profile_id, status')).toEqual([
        { recipient_profile_id: fx.studentA1.id, status: 'sent' },
      ]);
      // The queue only ever sends pending rows, so the generic recap does not follow.
      expect(await about('notification_queue', 'status')).toEqual([{ status: 'cancelled' }]);
    });

    it('sends the corrected text again when the teacher asks for it', async () => {
      await sendLessonSummaryAction(lessonId, 'Pierwsza wersja');
      const first = await lessonRow();
      await sendLessonSummaryAction(lessonId, 'Druga wersja');

      expect(sendMail.mock.calls.map(([mail]) => mail.html.includes('Druga wersja'))).toEqual([
        false,
        true,
      ]);
      const second = await lessonRow();
      expect(second.summary).toBe('Druga wersja');
      expect(Date.parse(second.summary_sent_at)).toBeGreaterThan(Date.parse(first.summary_sent_at));
    });

    it('mails once when the teacher asks twice at the same moment', async () => {
      const refused = {
        success: false,
        error: 'The summary is being sent or was just sent',
      };
      const results = await Promise.all([
        sendLessonSummaryAction(lessonId, MESSAGE),
        sendLessonSummaryAction(lessonId, MESSAGE),
      ]);

      expect(results).toEqual(
        expect.arrayContaining([refused, { success: true, summary: MESSAGE, sent: true }])
      );
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(await about('in_app_notifications', 'id')).toHaveLength(1);

      await expect(sendLessonSummaryAction(lessonId, MESSAGE)).resolves.toEqual(refused);
      expect(sendMail).toHaveBeenCalledTimes(1);
      // The refused send left no draft: the teacher sees the message as sent.
      expect(await draft()).toBeNull();
      expect(await getLessonDetail(lessonId)).toMatchObject({
        summary: MESSAGE,
        isSummaryDraft: false,
      });
    });

    it('keeps a text saved while the first one was being mailed as the next draft', async () => {
      sendMail.mockImplementation(async () => {
        await saveLessonSummaryAction(lessonId, 'Druga wersja');
        return { messageId: 'test' };
      });

      await expect(sendLessonSummaryAction(lessonId, MESSAGE)).resolves.toMatchObject({
        sent: true,
      });

      expect((await lessonRow()).summary).toBe(MESSAGE);
      expect(await getLessonDetail(lessonId)).toMatchObject({
        summary: 'Druga wersja',
        isSummaryDraft: true,
      });
    });

    it('sends the parent a copy that says whose lesson it was', async () => {
      const parent = await createRlsUser(fx.service, 'student', `summary-parent-${Date.now()}`, {
        is_student: false,
        is_parent: true,
        is_development: false,
      });
      try {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
        await sendLessonSummaryAction(lessonId, MESSAGE);

        expect(mailedTo()).toEqual([fx.studentA1.email, parent.email].sort());
        const copy = sendMail.mock.calls.find(([mail]) => mail.to === parent.email)?.[0];
        expect(copy.html).toContain('Ta wiadomość dotyczy lekcji ucznia');
        expect(copy.html).toContain('Żaneta Łęcka');
        expect(copy.html).toContain(MESSAGE);
      } finally {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: null });
        await fx.service.auth.admin.deleteUser(parent.userId);
      }
    });

    it.each([
      ['student mail is switched off', {}, 0],
      ['only another kind of student mail is on', { STUDENT_EMAIL_TYPES: 'student_welcome' }, 0],
      ['only the recap is on', { STUDENT_EMAIL_TYPES: 'lesson_recap' }, 1],
    ])('while %s: the inbox row always, mails: %#', async (_when, switches, mails) => {
      delete process.env.STUDENT_EMAILS_ENABLED;
      Object.assign(process.env, switches);

      await expect(sendLessonSummaryAction(lessonId, MESSAGE)).resolves.toMatchObject({
        success: true,
        sent: true,
      });

      expect(sendMail).toHaveBeenCalledTimes(mails);
      expect(await about('in_app_notifications', 'profile_id')).toHaveLength(1);
      expect((await lessonRow()).summary_sent_at).toEqual(expect.any(String));
    });

    it('a mail server that fails leaves the inbox row and a failed log entry to retry', async () => {
      sendMail.mockRejectedValue(new Error('451 try later'));

      await expect(sendLessonSummaryAction(lessonId, MESSAGE)).resolves.toMatchObject({
        success: true,
        sent: true,
      });

      expect(await about('notification_log', 'status, error_message')).toEqual([
        { status: 'failed', error_message: '451 try later' },
      ]);
      expect(await about('in_app_notifications', 'profile_id')).toHaveLength(1);
    });

    it('sends nothing to a student who turned recaps off, and says it was not sent', async () => {
      const recapPreference = (enabled: boolean) =>
        fx.service
          .from('notification_preferences')
          .update({ enabled })
          .eq('profile_id', fx.studentA1.id)
          .eq('notification_type', 'lesson_recap')
          .select('id');
      expect((await recapPreference(false)).data).toHaveLength(1);
      try {
        await expect(sendLessonSummaryAction(lessonId, MESSAGE)).resolves.toEqual({
          success: true,
          summary: MESSAGE,
          sent: false,
        });
        expect(sendMail).not.toHaveBeenCalled();
        expect(await about('in_app_notifications', 'id')).toEqual([]);
        expect(await about('notification_log', 'status')).toEqual([{ status: 'skipped' }]);
        expect(await lessonRow()).toEqual(NOTHING_SENT);
        expect(await draft()).toBe(MESSAGE);
      } finally {
        await recapPreference(true);
      }
    });
  });

  describe('saving', () => {
    it.each([
      ['a message with spaces around it, trimmed', `\n ${MESSAGE} \n`, MESSAGE],
      ['the longest allowed message', 'ż'.repeat(4000), 'ż'.repeat(4000)],
    ])('keeps %s, without sending it', async (_what, text, kept) => {
      await expect(saveLessonSummaryAction(lessonId, text)).resolves.toEqual({
        success: true,
        summary: kept,
      });
      expect(await draft()).toBe(kept);
      expect(await lessonRow()).toEqual(NOTHING_SENT);
      expect(sendMail).not.toHaveBeenCalled();
      expect(await about('in_app_notifications', 'id')).toEqual([]);
    });

    it.each([
      ['an empty message', ''],
      ['a message of spaces', ' \n\t '],
      ['a message one character too long', 'a'.repeat(4001)],
    ])('refuses %s, saved or sent, and keeps the old one', async (_what, text) => {
      await saveLessonSummaryAction(lessonId, 'Poprzednia');
      const refusal = { success: false, error: 'Empty or too long' };
      await expect(saveLessonSummaryAction(lessonId, text)).resolves.toEqual(refusal);
      await expect(sendLessonSummaryAction(lessonId, text)).resolves.toEqual(refusal);
      expect(await draft()).toBe('Poprzednia');
      expect(sendMail).not.toHaveBeenCalled();
    });

    it('leaves what the student was sent as it is, until the new text is sent too', async () => {
      await sendLessonSummaryAction(lessonId, 'Wysłana wersja');
      const sent = await lessonRow();

      await saveLessonSummaryAction(lessonId, 'Nowy szkic');
      expect(await lessonRow()).toEqual(sent);
      const forTeacher = await getLessonDetail(lessonId);
      expect(forTeacher).toMatchObject({ summary: 'Nowy szkic', isSummaryDraft: true });
      await actAs(fx.studentA1);
      const forStudent = await getLessonDetail(lessonId);
      expect(forStudent).toMatchObject({ summary: 'Wysłana wersja', isSummaryDraft: false });
      await actAs(fx.teacherA);

      await sendLessonSummaryAction(lessonId, 'Nowy szkic');
      expect((await lessonRow()).summary).toBe('Nowy szkic');
      expect(await draft()).toBeNull();
    });
  });

  describe('generating', () => {
    const facts = (): string => askModel.mock.calls[0][0].userMessage;

    it('gives the model what the lesson holds, in Polish, and saves the answer as a draft', async () => {
      const songId = await fx.seedSong('summary');
      await updateRow(fx.service, 'songs', songId, { title: 'Dziwny jest ten świat' });
      await updateRow(fx.service, 'lessons', lessonId, { notes: 'Pilnuj bicia w refrenie.' });
      await seedRow(fx.service, 'lesson_songs', {
        lesson_id: lessonId,
        song_id: songId,
        status: 'remembered',
        notes: 'bez kartki',
      });
      // The nearest later lesson that still takes place is the next one.
      const cancelled = { scheduled_at: '2030-05-27T16:00:00Z', status: 'CANCELLED' };
      const deleted = { scheduled_at: '2030-05-28T16:00:00Z', deleted_at: '2030-01-01T00:00:00Z' };
      for (const later of [cancelled, deleted, { scheduled_at: '2030-06-10T16:00:00Z' }]) {
        await seedLesson(later);
      }
      askModel.mockResolvedValue({ text: ` ${MESSAGE} `, finishReason: 'stop' });

      await expect(generateLessonSummaryAction(lessonId)).resolves.toEqual({
        success: true,
        summary: MESSAGE,
      });

      expect(facts().split('\n')).toEqual([
        'student_name: Żaneta',
        'lesson_date: 20 maja',
        'songs_practiced: Dziwny jest ten świat (z pamięci; bez kartki)',
        'teacher_notes: Pilnuj bicia w refrenie.',
        'homework: brak pracy domowej',
        'next_lesson: 10 czerwca',
      ]);
      expect(await draft()).toBe(MESSAGE);
      expect(await lessonRow()).toEqual(NOTHING_SENT);
      expect(sendMail).not.toHaveBeenCalled();
      const { data: log } = await fx.service
        .from('ai_generations')
        .select('is_successful')
        .eq('context_entity_id', lessonId);
      expect(log).toEqual([{ is_successful: true }]);
    });

    it('writes the message from the lesson itself when the model does not answer', async () => {
      await updateRow(fx.service, 'lessons', lessonId, { notes: 'Barre na F.' });
      askModel.mockRejectedValue(new Error('429 rate limited'));

      const result = await generateLessonSummaryAction(lessonId);

      const text = 'Cześć Żaneta,\nkrótko po lekcji z 20 maja.\n\nBarre na F.';
      expect(result).toMatchObject({ success: true, isTemplate: true });
      expect(await draft()).toContain(text);
    });

    describe('with AI switched off', () => {
      beforeEach(() => {
        process.env.NEXT_PUBLIC_AI_ENABLED = 'false';
      });
      afterEach(() => {
        process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
      });

      it('fills in an empty summary from the lesson and asks no model', async () => {
        await updateRow(fx.service, 'lessons', lessonId, { notes: 'Barre na F.' });

        const result = await generateLessonSummaryAction(lessonId);

        expect(result).toEqual({ success: true, summary: expect.stringContaining('Barre na F.') });
        expect(await draft()).toContain('Barre na F.');
        expect(askModel).not.toHaveBeenCalled();
        const { data: log } = await fx.service
          .from('ai_generations')
          .select('id')
          .eq('context_entity_id', lessonId);
        expect(log).toEqual([]);
      });

      it('never replaces a text the teacher saved, for example in another tab', async () => {
        await updateRow(fx.service, 'lessons', lessonId, { notes: 'Barre na F.' });
        await saveLessonSummaryAction(lessonId, 'Mój własny tekst');

        const result = await generateLessonSummaryAction(lessonId);

        expect(result).toEqual({ success: true, summary: 'Mój własny tekst' });
        expect(await draft()).toBe('Mój własny tekst');
      });

      it('returns a saved text also for a lesson with neither songs nor notes', async () => {
        await saveLessonSummaryAction(lessonId, 'Mój własny tekst');

        await expect(generateLessonSummaryAction(lessonId)).resolves.toEqual({
          success: true,
          summary: 'Mój własny tekst',
        });
        await expect(
          generateLessonSummaryAction(lessonId, 'Mój własny tekst')
        ).resolves.toMatchObject({ success: false });
        expect(await draft()).toBe('Mój własny tekst');
      });

      it('is open to a demo teacher who may write: only the model is closed to them', async () => {
        const own = await seedLesson({ teacher_id: demoTeacher.id, notes: 'Barre na F.' });
        await actAs(demoTeacher);
        process.env.DEMO_WRITES_ENABLED = 'true';
        try {
          await expect(generateLessonSummaryAction(own)).resolves.toEqual({
            success: true,
            summary: expect.stringContaining('Barre na F.'),
          });
          process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
          await expect(generateLessonSummaryAction(own)).resolves.toMatchObject({ success: false });
          expect(askModel).not.toHaveBeenCalled();
        } finally {
          delete process.env.DEMO_WRITES_ENABLED;
        }
      });

      it('gives a fresh, unsaved text to a teacher who cleared the saved one', async () => {
        await updateRow(fx.service, 'lessons', lessonId, { notes: 'Barre na F.' });
        await saveLessonSummaryAction(lessonId, 'Mój własny tekst');

        const result = await generateLessonSummaryAction(lessonId, 'Mój własny tekst');

        expect(result).toEqual({ success: true, summary: expect.stringContaining('Barre na F.') });
        expect(await draft()).toBe('Mój własny tekst');
      });
    });

    it('refuses a lesson with neither songs nor notes, without asking the model', async () => {
      await expect(generateLessonSummaryAction(lessonId)).resolves.toEqual({
        success: false,
        error: 'The lesson has no songs or notes to summarise yet',
      });
      expect(askModel).not.toHaveBeenCalled();
      expect(await draft()).toBeNull();
    });
  });

  describe('who may', () => {
    const actions: [string, () => Promise<unknown>][] = [
      ['generate', () => generateLessonSummaryAction(lessonId)],
      ['save', () => saveLessonSummaryAction(lessonId, MESSAGE)],
      ['send', () => sendLessonSummaryAction(lessonId, MESSAGE)],
    ];

    beforeEach(async () => {
      await updateRow(fx.service, 'lessons', lessonId, { notes: 'Notatki', summary: 'Poprzednia' });
      askModel.mockResolvedValue({ text: MESSAGE, finishReason: 'stop' });
    });

    describe.each(actions)('%s', (_name, act) => {
      it.each([
        ['another teacher', () => actAs(fx.teacherB), 'Lesson not found'],
        ["the lesson's student", () => actAs(fx.studentA1), 'Forbidden'],
        ['a signed-out visitor', async () => actAsAnonymous(), 'Lesson not found'],
        ['a demo teacher', () => actAs(demoTeacher), TEST_ACCOUNT_MUTATION_ERROR],
      ])('not %s', async (_who, signIn, error) => {
        await signIn();
        await expect(act()).resolves.toEqual({ success: false, error });
        expect(await lessonRow()).toEqual({ summary: 'Poprzednia', summary_sent_at: null });
        expect(await draft()).toBeNull();
        expect(askModel).not.toHaveBeenCalled();
        expect(sendMail).not.toHaveBeenCalled();
      });

      it('not even the teacher, once the lesson is deleted', async () => {
        await updateRow(fx.service, 'lessons', lessonId, { deleted_at: new Date().toISOString() });
        await expect(act()).resolves.toEqual({ success: false, error: 'Lesson not found' });
        expect(sendMail).not.toHaveBeenCalled();
      });

      it('an admin may', async () => {
        await actAs(admin);
        await expect(act()).resolves.toMatchObject({ success: true, summary: MESSAGE });
      });
    });
  });
});
