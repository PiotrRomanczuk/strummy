import type { SupabaseClient } from '@supabase/supabase-js';

import { generateLessonSummary, sendLessonSummary } from './lesson-summary';

const mockGenerate = jest.fn();
jest.mock('@/lib/ai/providers/text-output', () => ({
  generateTextOutput: (...args: unknown[]) => mockGenerate(...args),
}));
const mockSend = jest.fn();
const mockCancel = jest.fn();
jest.mock('@/lib/services/notification-service', () => ({
  sendNotification: (...args: unknown[]) => mockSend(...args),
  cancelPendingQueueEntries: (...args: unknown[]) => mockCancel(...args),
}));

const LESSON = {
  id: 'l1',
  student_id: 's1',
  teacher_id: 't1',
  scheduled_at: '2026-10-28T15:00:00Z',
  title: null,
  notes: 'Pilnuj bicia.',
  summary: null as string | null,
  lesson_summary_drafts: null as { body: string; updated_at: string } | null,
};

/** Every read resolves through maybeSingle/await; writes are recorded per table. */
function fakeClient(lesson: Partial<typeof LESSON> = {}, updateError: Error | null = null) {
  const inserts: Record<string, Record<string, unknown>> = {};
  const drafts: Record<string, unknown>[] = [];
  const updates: Record<string, Record<string, unknown>> = {};
  const deleted: string[] = [];

  const client = {
    from(table: string) {
      const single =
        table === 'lessons'
          ? { ...LESSON, ...lesson }
          : table === 'profiles'
            ? { first_name: 'Ania' }
            : null;
      const result = {
        data: table === 'lesson_songs' ? [] : single,
        error: null as Error | null,
      };
      const query: Record<string, unknown> = {
        select: () => query,
        eq: () => query,
        is: () => query,
        neq: () => query,
        gt: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: async () => result,
        then: (resolve: (value: typeof result) => void) => resolve(result),
        insert: async (row: Record<string, unknown>) => {
          inserts[table] = row;
          return { error: null };
        },
        upsert: async (row: Record<string, unknown>) => {
          drafts.push({ table, ...row });
          return { error: null };
        },
        update: (row: Record<string, unknown>) => {
          updates[table] = row;
          result.error = updateError;
          return query;
        },
        delete: () => {
          deleted.push(table);
          return query;
        },
      };
      return query;
    },
  };
  return { supabase: client as unknown as SupabaseClient, inserts, drafts, updates, deleted };
}

beforeEach(() => jest.clearAllMocks());

describe('generateLessonSummary', () => {
  it('saves the AI text as a draft when the model answers, not on the lesson', async () => {
    mockGenerate.mockResolvedValue({ text: 'Cześć Ania, super lekcja.' });
    const { supabase, drafts, updates } = fakeClient();

    const result = await generateLessonSummary(supabase, 'l1', 'p1');

    expect(result).toEqual({ ok: true, summary: 'Cześć Ania, super lekcja.' });
    expect(drafts).toEqual([
      { table: 'lesson_summary_drafts', lesson_id: 'l1', body: 'Cześć Ania, super lekcja.' },
    ]);
    expect(updates).toEqual({});
  });

  it.each([
    ['throws', () => mockGenerate.mockRejectedValue(new Error('402'))],
    [
      'answers with nothing',
      () => mockGenerate.mockResolvedValue({ text: ' ', finishReason: 'length' }),
    ],
  ])('falls back to the template when the model %s', async (_name, arrange) => {
    arrange();
    const { supabase, inserts, drafts } = fakeClient();

    const result = await generateLessonSummary(supabase, 'l1', 'p1');

    expect(result).toMatchObject({ ok: true, isTemplate: true });
    expect(drafts).toEqual([expect.objectContaining({ lesson_id: 'l1' })]);
    expect(drafts[0].body).toContain('Pilnuj bicia.');
    expect(inserts.ai_generations.is_successful).toBe(false);
    expect(inserts.ai_generations.error_message).toBeTruthy();
  });

  it('fills in from the lesson without asking a model while AI is off', async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = 'false';
    try {
      const { supabase, inserts, drafts } = fakeClient();
      const result = await generateLessonSummary(supabase, 'l1', 'p1');

      expect(result).toEqual({ ok: true, summary: expect.stringContaining('Pilnuj bicia.') });
      expect(drafts).toEqual([expect.objectContaining({ lesson_id: 'l1' })]);
      expect(mockGenerate).not.toHaveBeenCalled();
      expect(inserts).toEqual({});

      const saved = fakeClient({
        lesson_summary_drafts: { body: 'Mój tekst', updated_at: '2026-10-28T17:00:00Z' },
      });
      await expect(generateLessonSummary(saved.supabase, 'l1', 'p1')).resolves.toEqual({
        ok: true,
        summary: 'Mój tekst',
      });
      await expect(generateLessonSummary(saved.supabase, 'l1', 'p1', 'Mój tekst')).resolves.toEqual(
        { ok: true, summary: expect.stringContaining('Pilnuj bicia.') }
      );
      expect(saved.drafts).toEqual([]);
    } finally {
      process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
    }
  });
});

describe('sendLessonSummary', () => {
  const draft = { body: 'Szkic', updated_at: '2026-10-28T17:00:00Z' };

  it.each([
    ['the draft', { summary: 'Wysłane wcześniej', lesson_summary_drafts: draft }, 'Szkic'],
    [
      'the last text again when there is no draft',
      { summary: 'Wysłane wcześniej' },
      'Wysłane wcześniej',
    ],
  ])('sends %s, then keeps it on the lesson', async (_what, lesson, text) => {
    mockSend.mockResolvedValue({ success: true });
    const { supabase, updates, deleted } = fakeClient(lesson);

    await expect(sendLessonSummary(supabase, 'l1')).resolves.toEqual({
      ok: true,
      summary: text,
      sent: true,
    });
    expect(mockSend.mock.calls[0][0].templateData.summary).toBe(text);
    expect(updates.lessons.summary).toBe(text);
    expect(updates.lessons.summary_sent_at).toBe(updates.lessons.summary_generated_at);
    expect(deleted).toEqual(['lesson_summary_drafts']);
  });

  // A mail cannot be taken back: "not sent" would invite the teacher to send it twice.
  it('still says "sent" when the lesson could not be updated, and keeps the draft', async () => {
    mockSend.mockResolvedValue({ success: true });
    const { supabase, deleted } = fakeClient({ lesson_summary_drafts: draft }, new Error('down'));

    await expect(sendLessonSummary(supabase, 'l1')).resolves.toMatchObject({
      ok: true,
      sent: true,
    });
    expect(deleted).toEqual([]);
  });

  it("cancels only the student's queued recap when the parent's copy joined the queue", async () => {
    mockSend.mockResolvedValue({ success: true });
    await sendLessonSummary(fakeClient({ lesson_summary_drafts: draft }).supabase, 'l1');
    mockSend.mockResolvedValue({ success: true, isParentCopyQueued: true });
    await sendLessonSummary(fakeClient({ lesson_summary_drafts: draft }).supabase, 'l1');

    expect(mockCancel.mock.calls).toEqual([
      ['lesson', 'l1', 'lesson_recap', undefined],
      ['lesson', 'l1', 'lesson_recap', 's1'],
    ]);
  });

  it('leaves the draft alone when the notification failed', async () => {
    mockSend.mockResolvedValue({ success: false, error: 'SMTP down' });
    const { supabase, updates, deleted } = fakeClient({ lesson_summary_drafts: draft });

    await expect(sendLessonSummary(supabase, 'l1')).resolves.toEqual({
      ok: false,
      code: 'send_failed',
      message: 'SMTP down',
    });
    expect([updates, deleted]).toEqual([{}, []]);
  });

  it('has nothing to send without a draft or an earlier text', async () => {
    const { supabase } = fakeClient();
    await expect(sendLessonSummary(supabase, 'l1')).resolves.toMatchObject({ code: 'empty' });
    expect(mockSend).not.toHaveBeenCalled();
  });
});
