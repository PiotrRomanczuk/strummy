/**
 * The two lesson actions that ask a model — the summary and the draft from a
 * transcript — and the public demo account: it never reaches the model, also
 * when demo writes are enabled (guardDemoAI).
 */
import { generateLessonSummaryAction } from './lesson-summary-actions';
import { generateLessonDraftAction } from './transcript-draft-actions';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { generateLessonSummary } from '@/lib/services/lesson-summary';
import { generateLessonDraft } from '@/lib/services/lesson-transcript-draft';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/lesson-summary', () => ({ generateLessonSummary: jest.fn() }));
jest.mock('@/lib/services/lesson-transcript-draft', () => ({ generateLessonDraft: jest.fn() }));
jest.mock('@/lib/services/lesson-transcript-draft-apply', () => ({ applyLessonDraft: jest.fn() }));
jest.mock('@/lib/services/lesson-transcript-draft-access', () => ({
  managedLessonClient: jest.fn().mockResolvedValue({ ok: true, supabase: {} }),
}));

const LESSON_ID = '55555555-5555-4555-8555-555555555555';

function signInAs(role: 'teacher' | 'admin', isDevelopment: boolean) {
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'auth-1' },
    profileId: 'profile-1',
    isAdmin: role === 'admin',
    isTeacher: role === 'teacher',
    isStudent: false,
    isParent: false,
    isDevelopment,
  } as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
}

const ACTIONS = [
  ['generateLessonSummaryAction', generateLessonSummaryAction, generateLessonSummary],
  ['generateLessonDraftAction', generateLessonDraftAction, generateLessonDraft],
] as const;

describe.each(ACTIONS)('%s', (_name, action, model) => {
  const original = process.env.DEMO_WRITES_ENABLED;
  beforeEach(() => {
    jest.mocked(model).mockReset();
    jest.mocked(model).mockResolvedValue({ ok: true } as never);
    process.env.DEMO_WRITES_ENABLED = 'true';
  });
  afterEach(() => {
    if (original === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = original;
  });

  it.each(['teacher', 'admin'] as const)('refuses a demo %s: no model call', async (role) => {
    signInAs(role, true);
    expect(await action(LESSON_ID)).toEqual({
      success: false,
      error: 'AI features are not available on demo accounts',
    });
    expect(model).not.toHaveBeenCalled();
  });

  it('asks the model for an ordinary teacher', async () => {
    signInAs('teacher', false);
    expect(await action(LESSON_ID)).toMatchObject({ success: true });
    expect(model).toHaveBeenCalledTimes(1);
  });
});
