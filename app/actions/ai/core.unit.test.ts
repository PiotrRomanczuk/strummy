/**
 * Role gate of the assistant actions in ./core: only admin and teacher may
 * use them. A student or a caller without a session gets a refusal — for the
 * stream as a normal error chunk (the shape useAIChat/useAIStream expect),
 * for the other two as `{ error }`. Only the AI provider, the agent and the
 * auth lookup are mocked; the role check itself is the real one.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { generateAIResponseStream, generateAIResponse, getAvailableModels } from './core';
import { isStreamError } from '@/lib/ai/stream-error';

const mockProvider = {
  name: 'OpenRouter',
  isAvailable: jest.fn(),
  listModels: jest.fn(),
  complete: jest.fn(),
};

jest.mock('@/lib/ai', () => ({
  getAIProvider: () => Promise.resolve(mockProvider),
  isAIError: () => false,
}));

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: jest.fn(() => ({ insert: jest.fn().mockResolvedValue({ error: null }) })),
    })
  ),
}));

const mockRequireAIAuth = jest.fn();
jest.mock('@/lib/ai/auth', () => ({
  ...jest.requireActual('@/lib/ai/auth'),
  requireAIAuth: () => mockRequireAIAuth(),
}));

jest.mock('@/lib/ai/rate-limiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
}));

const mockChatAgent = jest.fn();
jest.mock('@/lib/ai/agent-execution', () => ({
  generateChatResponseAgent: (ctx: any) => mockChatAgent(ctx),
  extractAgentResult: () => ({ content: 'Agent reply' }),
  formatAgentError: () => 'Agent failed',
  isAgentSuccess: () => true,
}));

jest.mock('../ai-conversations', () => ({
  getConversation: jest.fn(),
  saveConversationMessages: jest.fn().mockResolvedValue(undefined),
  trackAIUsage: jest.fn().mockResolvedValue(undefined),
}));

async function collect(gen: AsyncGenerator<string>): Promise<string[]> {
  const out: string[] = [];
  for await (const chunk of gen) out.push(chunk);
  return out;
}

function signInAs(role: 'admin' | 'teacher' | 'student') {
  mockRequireAIAuth.mockResolvedValue({ id: 'u1', profileId: 'p1', role, email: 'x@test.dev' });
}

function signOut() {
  const { AIAuthError } = jest.requireActual('@/lib/ai/auth');
  mockRequireAIAuth.mockRejectedValue(
    new AIAuthError('UNAUTHENTICATED', 'Authentication required to use AI features.')
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockProvider.isAvailable.mockResolvedValue(true);
  mockProvider.listModels.mockResolvedValue([{ id: 'm1', name: 'Model 1' }]);
  mockProvider.complete.mockResolvedValue({ content: 'Provider reply' });
  mockChatAgent.mockResolvedValue({ ok: true });
  process.env.AI_USE_VERCEL_SDK = 'false';
});

describe.each(['admin', 'teacher'] as const)('%s may use the assistant', (role) => {
  beforeEach(() => signInAs(role));

  it('streams a reply', async () => {
    const chunks = await collect(generateAIResponseStream('hello') as any);
    expect(chunks.at(-1)).toContain('Provider reply');
    expect(chunks.some(isStreamError)).toBe(false);
  });

  it('gets a reply from generateAIResponse', async () => {
    expect(await generateAIResponse('hello')).toEqual({ content: 'Agent reply' });
  });

  it('lists models', async () => {
    const result = await getAvailableModels();
    expect(result.models).toHaveLength(1);
    expect(result.error).toBeUndefined();
  });
});

describe.each([
  ['a student', () => signInAs('student'), /not permitted/],
  ['a caller without a session', signOut, /Authentication required/],
])('%s is refused', (_label, setUp, message) => {
  beforeEach(() => setUp());

  it('gets one error chunk from the stream and no provider call', async () => {
    const chunks = await collect(generateAIResponseStream('hello') as any);
    expect(chunks).toHaveLength(1);
    expect(isStreamError(chunks[0])).toBe(true);
    expect(chunks[0]).toMatch(message);
    expect(mockProvider.complete).not.toHaveBeenCalled();
  });

  it('gets an error from generateAIResponse and no agent call', async () => {
    const result = await generateAIResponse('hello');
    expect(result.error).toMatch(message);
    expect(result.content).toBeUndefined();
    expect(mockChatAgent).not.toHaveBeenCalled();
  });

  it('gets an error from getAvailableModels and no model list', async () => {
    const result = await getAvailableModels();
    expect(result.error).toMatch(message);
    expect(mockProvider.listModels).not.toHaveBeenCalled();
  });
});
