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
  summary_generated_at: null as string | null,
  summary_sent_at: null as string | null,
  lesson_summary_drafts: null as { body: string; updated_at: string } | null,
};

/**
 * Every read resolves through maybeSingle/await; writes are recorded per table.
 * The lesson keeps its updates, and an update whose filters no longer fit the row
 * changes nothing. `publishError`: the update that puts the text on the lesson fails.
 * The draft row is `lesson_summary_drafts` of the lesson; an upsert replaces it.
 */
function fakeClient(lesson: Partial<typeof LESSON> = {}, publishError: Error | null = null) {
  const row: Record<string, unknown> = { ...LESSON, ...lesson };
  const inserts: Record<string, Record<string, unknown>> = {};
  const drafts: Record<string, unknown>[] = [];
  const updates: Record<string, Record<string, unknown>> = {};
  const deleted: string[] = [];

  const client = {
    from(table: string) {
      const single =
        table === 'lessons'
          ? { ...row }
          : table === 'profiles'
            ? { first_name: 'Ania' }
            : table === 'lesson_summary_drafts'
              ? row.lesson_summary_drafts
              : null;
      const result = {
        data: (table === 'lesson_songs' ? [] : single) as unknown,
        error: null as Error | null,
      };
      let patch: Record<string, unknown> | null = null;
      const filters: [string, unknown][] = [];
      const filter = (column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      };
      const write = () => {
        if (!patch) return;
        if (table === 'lesson_summary_drafts') {
          updates[table] = patch;
          return;
        }
        if (publishError && 'summary' in patch) {
          result.error = publishError;
          return;
        }
        const fits = filters.every(([column, value]) => row[column] === value);
        if (fits) updates[table] = Object.assign(updates[table] ?? {}, patch);
        if (fits) Object.assign(row, patch);
        result.data = fits ? [{ id: row.id }] : [];
      };
      const query: Record<string, unknown> = {
        select: () => query,
        eq: filter,
        is: filter,
        neq: () => query,
        gt: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: async () => result,
        then: (resolve: (value: typeof result) => void) => {
          write();
          resolve(result);
        },
        insert: async (row: Record<string, unknown>) => {
          inserts[table] = row;
          return { error: null };
        },
        upsert: async (values: Record<string, unknown>) => {
          drafts.push({ table, ...values });
          row.lesson_summary_drafts = { body: values.body, updated_at: new Date().toISOString() };
          return { error: null };
        },
        update: (values: Record<string, unknown>) => {
          patch = values;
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
    ['the draft', { summary: 'Wysłane wcześniej', lesson_summary_drafts: draft }, 'Szkic', 1],
    [
      'the last text again when there is no draft',
      { summary: 'Wysłane wcześniej' },
      'Wysłane wcześniej',
      0,
    ],
  ])('sends %s, then keeps it on the lesson', async (_what, lesson, text, removed) => {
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
    expect(deleted).toHaveLength(removed);
  });

  // A mail cannot be taken back: "not sent" would invite the teacher to send it twice.
  it('still says "sent" when the lesson could not be updated, and keeps the draft', async () => {
    mockSend.mockResolvedValue({ success: true });
    const { supabase, updates, deleted } = fakeClient(
      { lesson_summary_drafts: draft },
      new Error('down')
    );

    await expect(sendLessonSummary(supabase, 'l1')).resolves.toMatchObject({
      ok: true,
      sent: true,
    });
    expect(deleted).toEqual([]);
    // The lesson still says that a message went out.
    expect(updates.lessons).toEqual({ summary_sent_at: expect.any(String) });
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
    const sentAt = '2026-10-28T16:00:00+00:00';
    const { supabase, updates, deleted } = fakeClient({
      lesson_summary_drafts: draft,
      summary_sent_at: sentAt,
    });

    await expect(sendLessonSummary(supabase, 'l1')).resolves.toEqual({
      ok: false,
      code: 'send_failed',
      message: 'SMTP down',
    });
    expect([updates.lessons, deleted]).toEqual([{ summary_sent_at: sentAt }, []]);
  });

  it.each([
    ['throws', () => mockSend.mockRejectedValue(new Error('down')), { rejects: true }],
    [
      'is withheld by a preference',
      () => mockSend.mockResolvedValue({ success: true, skipped: true }),
      { rejects: false },
    ],
  ])('says it was not sent when the notification %s', async (_what, arrange, { rejects }) => {
    arrange();
    const { supabase, updates } = fakeClient({ lesson_summary_drafts: draft });
    const sending = sendLessonSummary(supabase, 'l1');
    if (rejects) await expect(sending).rejects.toThrow('down');
    else await expect(sending).resolves.toMatchObject({ ok: true, sent: false });
    expect(updates.lessons).toEqual({ summary_sent_at: null });
  });

  describe('asked for twice', () => {
    beforeEach(() => mockSend.mockResolvedValue({ success: true }));

    it.each([
      ['a first message', {}],
      ['a message sent again', { summary_sent_at: '2026-10-28T16:00:00+00:00' }],
    ])('sends %s once when both arrive together', async (_what, lesson) => {
      const { supabase } = fakeClient({ ...lesson, lesson_summary_drafts: draft });
      const results = await Promise.all([
        sendLessonSummary(supabase, 'l1'),
        sendLessonSummary(supabase, 'l1'),
      ]);
      expect(mockSend).toHaveBeenCalledTimes(1);
      expect(results.map((r) => (r.ok ? 'sent' : r.code)).sort()).toEqual(['already_sent', 'sent']);
    });

    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    const published = (at: string) => ({ summary_generated_at: at, summary_sent_at: at });
    it.each([
      ['refuses while another send is under way', { summary_sent_at: ago(5_000) }, 0],
      [
        'refuses the text that just went out',
        { summary: 'Szkic', lesson_summary_drafts: null, ...published(ago(5_000)) },
        0,
      ],
      [
        'sends a corrected text at once',
        { summary: 'Szkic z błędem', ...published(ago(5_000)) },
        1,
      ],
      [
        'sends the same text again after a minute',
        { summary: 'Szkic', lesson_summary_drafts: null, ...published(ago(61_000)) },
        1,
      ],
    ])('%s', async (_what, lesson, mails) => {
      const unsent = { body: 'Szkic', updated_at: ago(0) };
      const { supabase } = fakeClient({ lesson_summary_drafts: unsent, ...lesson });
      const result = await sendLessonSummary(supabase, 'l1');
      expect(result).toMatchObject(mails ? { ok: true, sent: true } : { code: 'already_sent' });
      expect(mockSend).toHaveBeenCalledTimes(mails);
    });
  });

  describe('with a text from the editor', () => {
    const justSent = () => {
      const at = new Date().toISOString();
      return { summary: 'Szkic', summary_generated_at: at, summary_sent_at: at };
    };

    it('sends that text, not the saved draft, and removes it as a draft', async () => {
      mockSend.mockResolvedValue({ success: true });
      const { supabase, updates, drafts, deleted } = fakeClient({ lesson_summary_drafts: draft });
      await sendLessonSummary(supabase, 'l1', 'Poprawiony');
      expect(mockSend.mock.calls[0][0].templateData.summary).toBe('Poprawiony');
      expect(drafts).toEqual([
        { table: 'lesson_summary_drafts', lesson_id: 'l1', body: 'Poprawiony' },
      ]);
      expect(updates.lessons.summary).toBe('Poprawiony');
      expect(deleted).toEqual(['lesson_summary_drafts']);
    });

    it.each([
      ['the text that just went out', justSent(), 'Szkic'],
      [
        'another text while a send is under way',
        { summary_sent_at: new Date().toISOString() },
        'Druga wersja',
      ],
    ])('refuses %s and saves nothing', async (_what, lesson, text) => {
      const { supabase, updates, drafts } = fakeClient(lesson);
      await expect(sendLessonSummary(supabase, 'l1', text)).resolves.toMatchObject({
        code: 'already_sent',
      });
      expect([drafts, updates]).toEqual([[], {}]);
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('keeps a draft saved while the mail was going out', async () => {
      const { supabase, updates, deleted } = fakeClient();
      mockSend.mockImplementation(async () => {
        await supabase.from('lesson_summary_drafts').upsert({ lesson_id: 'l1', body: 'Nowszy' });
        return { success: true };
      });
      await expect(sendLessonSummary(supabase, 'l1', 'Szkic')).resolves.toMatchObject({
        sent: true,
      });
      expect(updates.lessons.summary).toBe('Szkic');
      expect(deleted).toEqual([]);
      // Written again, so that the database stamps it after the send.
      expect(updates.lesson_summary_drafts).toEqual({ body: 'Nowszy' });
    });
  });

  it('has nothing to send without a draft or an earlier text', async () => {
    const { supabase } = fakeClient();
    await expect(sendLessonSummary(supabase, 'l1')).resolves.toMatchObject({ code: 'empty' });
    expect(mockSend).not.toHaveBeenCalled();
  });
});
