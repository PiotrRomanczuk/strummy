/**
 * @jest-environment node
 */
import { POST } from './route';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { generateLessonSummary, sendLessonSummary } from '@/lib/services/lesson-summary';
import { managedLessonClient } from '@/lib/services/lesson-transcript-draft-access';
import { callAs } from '@/lib/testing/api-auth-as';
import { fakeSupabase } from '@/lib/testing/query-chain-mock';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/services/lesson-summary', () => ({
  generateLessonSummary: jest.fn(),
  saveLessonSummary: jest.fn(),
  sendLessonSummary: jest.fn(),
}));
jest.mock('@/lib/services/lesson-transcript-draft-access', () => ({
  managedLessonClient: jest.fn(),
}));

const LESSON_ID = '55555555-5555-4555-8555-555555555555';

const post = (body: Record<string, unknown> = {}) =>
  POST(
    new Request(`http://localhost/api/lessons/${LESSON_ID}/summary`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: LESSON_ID }) }
  );

/** The lesson as the route reads it: with this summary saved. */
function lessonWith(summary: string | null) {
  const { client } = fakeSupabase({ lessons: [{ data: { summary } }] });
  jest.mocked(managedLessonClient).mockResolvedValue({ ok: true, supabase: client as never });
}

describe('POST /api/lessons/[id]/summary: the demo account and the model', () => {
  const original = process.env.DEMO_WRITES_ENABLED;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.DEMO_WRITES_ENABLED = 'true';
    jest.mocked(generateLessonSummary).mockResolvedValue({ ok: true, summary: 'Generated' });
    lessonWith(null);
  });
  afterEach(() => {
    if (original === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = original;
  });

  it.each(['demo-teacher', 'demo-admin'] as const)(
    'refuses a %s, also with demo writes enabled: no model call',
    async (caller) => {
      callAs(caller);
      const res = await post();
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        error: 'AI features are not available on demo accounts',
      });
      expect(generateLessonSummary).not.toHaveBeenCalled();
    }
  );

  it('refuses a demo teacher a new summary when one is saved', async () => {
    callAs('demo-teacher');
    lessonWith('Saved');
    expect((await post({ regenerate: true })).status).toBe(403);
    expect(generateLessonSummary).not.toHaveBeenCalled();
  });

  it('hands a text to be sent to the send, which saves it only when it is not refused', async () => {
    callAs('demo-teacher');
    const message = 'The summary is being sent or was just sent';
    jest.mocked(sendLessonSummary).mockResolvedValue({ ok: false, code: 'already_sent', message });
    const { client } = fakeSupabase({});
    jest.mocked(managedLessonClient).mockResolvedValue({ ok: true, supabase: client as never });

    const res = await post({ text: 'Written by hand', send: true });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: message, code: 'already_sent' });
    expect(sendLessonSummary).toHaveBeenCalledWith(client, LESSON_ID, 'Written by hand');
  });

  it("takes a demo teacher's own text: the model is not asked", async () => {
    callAs('demo-teacher');
    expect((await post({ text: 'Written by hand' })).status).toBe(200);
    expect(generateLessonSummary).not.toHaveBeenCalled();
  });

  it('fills in for a demo teacher while AI is off: no model is involved', async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = 'false';
    try {
      callAs('demo-teacher');
      expect((await post()).status).toBe(200);
      expect(generateLessonSummary).toHaveBeenCalledTimes(1);
    } finally {
      process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
    }
  });

  it.each([{}, { text: 'Mój tekst' }, { send: true }])(
    'refuses a demo teacher every write while demo writes and AI are off: %j',
    async (body) => {
      delete process.env.DEMO_WRITES_ENABLED;
      process.env.NEXT_PUBLIC_AI_ENABLED = 'false';
      try {
        callAs('demo-teacher');
        const res = await post(body);
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
        expect(generateLessonSummary).not.toHaveBeenCalled();
        expect(sendLessonSummary).not.toHaveBeenCalled();
      } finally {
        process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
      }
    }
  );

  it('generates for an ordinary teacher', async () => {
    callAs('teacher');
    expect((await post()).status).toBe(200);
    expect(generateLessonSummary).toHaveBeenCalledTimes(1);
  });
});
