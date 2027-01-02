/**
 * AI Server Actions Tests
 *
 * The non-streaming lesson notes and assignment actions, the model list, and the
 * model name sent to each kind of provider. Only the model calls, the sign-in
 * lookup and the rate limiter are faked.
 * The role gate of the assistant actions is in ../ai/core.unit.test.ts.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { generateLessonNotes, generateAssignment, getAvailableModels } from '../ai';
import { getProviderAppropriateModel } from '../ai/shared';
import { FALLBACK_PROVIDER_NAME } from '@/lib/ai/providers/fallback';
import type { AIProvider } from '@/lib/ai';

// Mock AI provider
const mockGetAIProvider = jest.fn();
jest.mock('@/lib/ai', () => ({
  getAIProvider: () => mockGetAIProvider(),
  isAIError: (error: any) => error?.isAIError === true,
}));

// Mock Supabase with auth
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: 'test-user-id', email: 'test@example.com' } },
        }),
      },
    })
  ),
}));

// Mock auth [BMS-107]
const mockRequireAIAuth = jest.fn();
jest.mock('@/lib/ai/auth', () => ({
  requireAIAuth: () => mockRequireAIAuth(),
  assertAgentAccess: jest.requireActual('@/lib/ai/auth').assertAgentAccess,
  AIAuthError: class AIAuthError extends Error {
    code: string;
    status: number;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
      this.status = code === 'UNAUTHENTICATED' ? 401 : 403;
    }
  },
}));

// Mock rate limiter [BMS-108]
const mockCheckRateLimit = jest.fn();
jest.mock('@/lib/ai/rate-limiter', () => ({
  checkRateLimit: (...args: any[]) => mockCheckRateLimit(...args),
}));

// Only the calls that reach a model are faked; reading their answers is the real code.
const mockGenerateLessonNotesAgent = jest.fn();
const mockGenerateAssignmentAgent = jest.fn();

jest.mock('@/lib/ai/agent-execution', () => ({
  ...jest.requireActual('@/lib/ai/execution/response-utils'),
  generateEmailDraftAgent: jest.fn(),
  generateLessonNotesAgent: (context: any) => mockGenerateLessonNotesAgent(context),
  generateAssignmentAgent: (context: any) => mockGenerateAssignmentAgent(context),
  generatePostLessonSummaryAgent: jest.fn(),
  analyzeStudentProgressAgent: jest.fn(),
  generateAdminInsightsAgent: jest.fn(),
}));

const answered = (content: string) => ({ success: true, result: { content } });
const failed = (code: string, message: string) => ({ success: false, error: { code, message } });

// Default: authenticated admin user with rate limiting allowed
beforeEach(() => {
  mockRequireAIAuth.mockResolvedValue({
    id: 'test-user-id',
    // Deliberately distinct from `id`: `profiles.id` is an independent PK
    // from the auth session id post-S2, and requireAIAuth resolves both.
    profileId: 'test-profile-id',
    role: 'admin',
    email: 'admin@test.com',
  });
  mockCheckRateLimit.mockResolvedValue({ allowed: true });
});

describe('getProviderAppropriateModel', () => {
  const saved = {
    ollama: process.env.OLLAMA_DEFAULT_MODEL,
    paid: process.env.OPENROUTER_ALLOW_PAID,
  };

  beforeEach(() => {
    delete process.env.OLLAMA_DEFAULT_MODEL;
    delete process.env.OPENROUTER_ALLOW_PAID;
  });

  afterAll(() => {
    if (saved.ollama !== undefined) process.env.OLLAMA_DEFAULT_MODEL = saved.ollama;
    if (saved.paid !== undefined) process.env.OPENROUTER_ALLOW_PAID = saved.paid;
  });

  it.each([
    ['Ollama', 'meta-llama/llama-3.2-1b-instruct:free', 'llama3.2:1b'],
    ['OpenRouter', 'meta-llama/llama-3.2-1b-instruct:free', 'meta-llama/llama-3.2-1b-instruct'],
    [
      FALLBACK_PROVIDER_NAME,
      'meta-llama/llama-3.2-1b-instruct:free',
      'meta-llama/llama-3.2-1b-instruct:free',
    ],
  ])('asks the %s provider for %s as %s', async (name, requested, sent) => {
    const provider = { name } as AIProvider;

    await expect(getProviderAppropriateModel(provider, requested)).resolves.toBe(sent);
  });
});

describe('getAvailableModels', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return models from AI provider', async () => {
    const mockModels = [
      { id: 'model-1', name: 'GPT-4' },
      { id: 'model-2', name: 'Claude 3' },
    ];

    mockGetAIProvider.mockResolvedValue({
      name: 'OpenRouter',
      listModels: jest.fn().mockResolvedValue(mockModels),
    });

    const result = await getAvailableModels();

    expect(result.models).toEqual(mockModels);
    expect(result.providerName).toBe('OpenRouter');
    expect(result.error).toBeUndefined();
  });

  it('should handle provider errors', async () => {
    mockGetAIProvider.mockRejectedValue(new Error('API error'));

    const result = await getAvailableModels();

    expect(result.models).toBeUndefined();
    expect(result.providerName).toBeUndefined();
    expect(result.error).toBe('API error');
  });

  it('should handle unknown error types', async () => {
    mockGetAIProvider.mockRejectedValue('String error');

    const result = await getAvailableModels();

    expect(result.models).toBeUndefined();
    expect(result.error).toBe('Failed to fetch available models.');
  });
});

describe('generateLessonNotes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should generate lesson notes successfully', async () => {
    mockGenerateLessonNotesAgent.mockResolvedValue(answered('Generated lesson notes'));

    const params = {
      studentName: 'John Doe',
      songsCovered: ['Wonderwall', 'Blackbird'],
      lessonTopic: 'Chord progressions',
      duration: 60,
      teacherNotes: 'Great progress',
    };

    const result = await generateLessonNotes(params);

    expect(result).toEqual({ success: true, notes: 'Generated lesson notes' });
    expect(mockGenerateLessonNotesAgent).toHaveBeenCalledWith(
      expect.objectContaining({
        student_name: 'John Doe',
        lesson_topic: 'Chord progressions',
        songs_covered: 'Wonderwall, Blackbird',
      })
    );
  });

  it('tells the user the AI service is unavailable when the agent fails', async () => {
    mockGenerateLessonNotesAgent.mockResolvedValue(failed('EXECUTION_FAILED', 'socket hang up'));

    const result = await generateLessonNotes({
      studentName: 'John',
      songsCovered: [],
      lessonTopic: 'Test',
    });

    expect(result).toEqual({
      success: false,
      notes: '',
      error: 'AI service is currently unavailable. Please try again in a moment.',
    });
  });

  it('should handle unexpected errors', async () => {
    mockGenerateLessonNotesAgent.mockRejectedValue(new Error('Network timeout'));

    const result = await generateLessonNotes({
      studentName: 'John',
      songsCovered: [],
      lessonTopic: 'Test',
    });

    expect(result).toEqual({ success: false, notes: '', error: 'Network timeout' });
  });

  it('should handle non-Error exceptions', async () => {
    mockGenerateLessonNotesAgent.mockRejectedValue('String error');

    const result = await generateLessonNotes({
      studentName: 'Test',
      songsCovered: [],
      lessonTopic: 'Test',
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('Failed to generate lesson notes');
  });
});

describe('generateAssignment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should generate assignment successfully', async () => {
    mockGenerateAssignmentAgent.mockResolvedValue(answered('Practice C Major scale'));

    const result = await generateAssignment({
      studentName: 'Jane Doe',
      studentLevel: 'beginner',
      recentSongs: ['Wonderwall', 'Blackbird'],
      focusArea: 'Scales',
      duration: '1 week',
    });

    expect(result).toEqual({ success: true, assignment: 'Practice C Major scale' });
    expect(mockGenerateAssignmentAgent).toHaveBeenCalledWith(
      expect.objectContaining({
        student_name: 'Jane Doe',
        student_level: 'beginner',
        song_title: 'Wonderwall',
        assignment_focus: 'Scales',
        duration_weeks: '1 week',
      })
    );
  });

  it('should handle agent failure', async () => {
    mockGenerateAssignmentAgent.mockResolvedValue(failed('OVERLOADED', 'Model overloaded'));

    const result = await generateAssignment({
      studentName: 'Jane',
      studentLevel: 'beginner',
      recentSongs: [],
      focusArea: 'Test',
      duration: '1 week',
    });

    expect(result).toEqual({ success: false, assignment: '', error: 'Model overloaded' });
  });

  it('should handle empty recent songs', async () => {
    mockGenerateAssignmentAgent.mockResolvedValue(answered('General practice assignment'));

    const result = await generateAssignment({
      studentName: 'Jane',
      studentLevel: 'intermediate',
      recentSongs: [], // Empty array
      focusArea: 'Technique',
      duration: '2 weeks',
    });

    expect(result.success).toBe(true);
    expect(mockGenerateAssignmentAgent).toHaveBeenCalledWith(
      expect.objectContaining({
        song_title: '', // Should default to empty string
      })
    );
  });
});

describe.each([
  [
    'generateLessonNotes',
    () => generateLessonNotes({ studentName: 'Test', songsCovered: [], lessonTopic: 'Test' }),
    'lesson-notes-assistant',
  ],
  [
    'generateAssignment',
    () =>
      generateAssignment({
        studentName: 'Test',
        studentLevel: 'beginner',
        recentSongs: [],
        focusArea: 'Test',
        duration: '1 week',
      }),
    'assignment-generator',
  ],
])('%s before the model is asked', (_action, run, agentId) => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('refuses a caller without a session [BMS-107]', async () => {
    mockRequireAIAuth.mockRejectedValue(new Error('Authentication required to use AI features.'));

    const result = await run();

    expect(result).toMatchObject({
      success: false,
      error: 'Authentication required to use AI features.',
    });
    expect(mockGenerateLessonNotesAgent).not.toHaveBeenCalled();
    expect(mockGenerateAssignmentAgent).not.toHaveBeenCalled();
  });

  it('refuses a caller over the rate limit and says when to retry [BMS-108]', async () => {
    mockCheckRateLimit.mockResolvedValue({ allowed: false, retryAfter: 30 });

    const result = await run();

    expect(result).toMatchObject({
      success: false,
      error: 'Rate limit exceeded. Please try again in 30 seconds.',
    });
    expect(mockCheckRateLimit).toHaveBeenCalledWith('test-user-id', 'admin', agentId);
    expect(mockGenerateLessonNotesAgent).not.toHaveBeenCalled();
    expect(mockGenerateAssignmentAgent).not.toHaveBeenCalled();
  });
});
