/** The AI switch in its default, off state: pages, server paths and models all refuse. */
import { AIAuthError, requireAIAuth } from '@/lib/ai/auth';
import { getAIProvider } from '@/lib/ai/provider-factory';
import { structuredModel } from '@/lib/ai/providers/vercel-ai-adapter';
import { checkOllama, checkOpenRouter } from '@/lib/health/checkers';
import { generateLessonDraft } from '@/lib/services/lesson-transcript-draft';

import { AI_DISABLED_MESSAGE, isAiEnabled } from './ai';
import { getEnabledModules, isRouteEnabled } from './modules';

// ESM only; no test here reaches a real client.
jest.mock('ai', () => ({}));
jest.mock('@ai-sdk/openai-compatible', () => ({ createOpenAICompatible: jest.fn() }));

const original = process.env.NEXT_PUBLIC_AI_ENABLED;
const setSwitch = (value: string | undefined) => {
  if (value === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED;
  else process.env.NEXT_PUBLIC_AI_ENABLED = value;
};

beforeEach(() => setSwitch(undefined));
afterAll(() => setSwitch(original));

describe('AI switch', () => {
  it.each([[undefined], [''], ['false'], ['1'], ['TRUE']])('is off for %p', (value) => {
    setSwitch(value);
    expect(isAiEnabled()).toBe(false);
  });

  it('is on only for "true"', () => {
    setSwitch('true');
    expect(isAiEnabled()).toBe(true);
  });
});

describe('with AI off', () => {
  it.each([
    '/dashboard/ai',
    '/dashboard/ai/chat',
    '/dashboard/admin/prompts',
    '/api/ai/debug',
    '/api/admin/song-chord-extract',
  ])('closes %s', (path) => {
    expect(isRouteEnabled(path)).toBe(false);
    setSwitch('true');
    expect(isRouteEnabled(path)).toBe(true);
  });

  it('leaves the other modules alone', () => {
    expect(getEnabledModules().has('ai')).toBe(false);
    expect(getEnabledModules().has('lessons')).toBe(true);
    expect(isRouteEnabled('/dashboard/songs')).toBe(true);
    expect(isRouteEnabled('/dashboard/admin/debug')).toBe(true);
  });

  it('refuses the caller before looking at the session', async () => {
    await expect(requireAIAuth()).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: AI_DISABLED_MESSAGE,
    });
    await expect(requireAIAuth()).rejects.toBeInstanceOf(AIAuthError);
  });

  it('hands out no model', async () => {
    await expect(getAIProvider()).rejects.toThrow(AI_DISABLED_MESSAGE);
    expect(() => structuredModel('any/model')).toThrow(AI_DISABLED_MESSAGE);
  });

  it('refuses a transcript draft without touching the database', async () => {
    const from = jest.fn();
    const result = await generateLessonDraft({ from } as never, 'l1', 'p1');
    expect(result).toMatchObject({ ok: false, code: 'ai_disabled' });
    expect(from).not.toHaveBeenCalled();
  });

  it('reports the AI services as switched off, not broken', async () => {
    for (const check of [await checkOpenRouter(), await checkOllama()]) {
      expect(check).toMatchObject({ status: 'unconfigured', message: AI_DISABLED_MESSAGE });
    }
  });
});
