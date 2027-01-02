/**
 * AI Generation Logging Integration Tests
 *
 * Verifies that all streaming agent functions log their results
 * to the ai_generations table on both success and failure.
 *
 * @see app/actions/ai/shared.ts — executeAgentStream, saveAIGeneration
 * @see supabase/migrations/20260210000000_table_ai_generations.sql
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { setImmediate as nextTurn } from 'node:timers/promises';

// ── Track all Supabase inserts ──────────────────────────────────
const insertedRows: Record<string, unknown>[] = [];
const mockInsert = jest.fn((row: Record<string, unknown>) => {
  insertedRows.push(row);
  return Promise.resolve({ data: row, error: null });
});

const mockFrom = jest.fn((table: string) => {
  if (table === 'ai_generations') {
    return { insert: mockInsert };
  }
  // Default pass-through for other tables
  return {
    insert: jest.fn().mockResolvedValue({ data: null, error: null }),
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: null, error: null }),
  };
});

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: 'test-user-id', email: 'test@example.com' } },
        }),
      },
      from: mockFrom,
    })
  ),
}));

// Deliberately DIFFERENT from the auth user id above: ai_generations.profile_id
// is a profiles.id FK, and seeding it with auth.uid() raised a swallowed FK
// violation so generations were never logged. Keeping the two ids distinct is
// what makes the assertions below a regression guard rather than a tautology.
const MOCK_PROFILE_ID = 'test-profile-id';

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn().mockResolvedValue({
    user: { id: 'test-user-id', email: 'test@example.com' },
    profileId: 'test-profile-id',
    isAdmin: false,
    isTeacher: true,
    isStudent: false,
    isDevelopment: false,
  }),
}));

// ── Mock auth ──────────────────────────────────────────────────
const mockRequireAIAuth = jest.fn();
jest.mock('@/lib/ai/auth', () => ({
  requireAIAuth: () => mockRequireAIAuth(),
}));

// ── Mock rate limiter ──────────────────────────────────────────
jest.mock('@/lib/ai/rate-limiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({ allowed: true }),
}));

// ── Mock registry (getAgent, prepareContext, buildSystemPrompt, buildUserMessage) ──
const mockGetAgent = jest.fn();
const mockPrepareContext = jest.fn();
const mockBuildSystemPrompt = jest.fn();
const mockBuildUserMessage = jest.fn();

jest.mock('@/lib/ai/registry', () => ({
  getAgent: (...args: any[]) => mockGetAgent(...args),
  prepareContext: (...args: any[]) => mockPrepareContext(...args),
  buildSystemPrompt: (...args: any[]) => mockBuildSystemPrompt(...args),
  buildUserMessage: (...args: any[]) => mockBuildUserMessage(...args),
  validateRequest: jest.fn().mockResolvedValue(undefined),
  checkPermissions: jest.fn().mockResolvedValue(undefined),
  // Keep other exports as stubs
  executeAgent: jest.fn(),
  executeAgentCore: jest.fn(),
  getAllAgents: jest.fn().mockReturnValue([]),
  getAvailableAgents: jest.fn().mockReturnValue([]),
  hasAgent: jest.fn(),
  registerAgent: jest.fn(),
  unregisterAgent: jest.fn(),
  getRegistryStats: jest.fn(),
  agentRegistry: {},
  validateSpecification: jest.fn(),
  validateRequest: jest.fn(),
  validateSensitiveData: jest.fn(),
  checkPermissions: jest.fn(),
  validateContext: jest.fn(),
  fetchContextData: jest.fn(),
  getAnalytics: jest.fn(),
  getDatabaseAnalytics: jest.fn(),
  getPerformanceMetrics: jest.fn(),
  logExecution: jest.fn(),
  addToExecutionLog: jest.fn(),
  clearExecutionLog: jest.fn(),
  generateRequestId: jest.fn().mockReturnValue('req_test'),
  hashInput: jest.fn().mockReturnValue('hash_test'),
}));

// ── Mock AI provider with streaming ────────────────────────────
const MOCK_STREAMED_CONTENT = 'AI generated test content for guitar lesson notes';

function createMockStreamingProvider() {
  return {
    name: 'MockProvider',
    isAvailable: jest.fn().mockResolvedValue(true),
    listModels: jest.fn().mockResolvedValue([]),
    getConfig: jest.fn().mockReturnValue({}),
    complete: jest.fn().mockResolvedValue({ content: MOCK_STREAMED_CONTENT }),
    async *completeStream() {
      // Yield content in 3 chunks to simulate real streaming
      yield { content: 'AI generated ', done: false };
      yield { content: 'test content ', done: false };
      yield { content: 'for guitar lesson notes', done: true };
    },
  };
}

const mockGetAIProvider = jest.fn();
jest.mock('@/lib/ai', () => ({
  getAIProvider: () => mockGetAIProvider(),
  isAIError: (error: any) => error?.error !== undefined,
}));

// ── Mock model mappings ────────────────────────────────────────
jest.mock('@/lib/ai/model-mappings', () => ({
  mapToOllamaModel: (model: string) => model,
  // Mirrors the real helper: strips the retired OpenRouter `:free` suffix.
  // Omitting it made every streaming path throw "resolveOpenRouterModel is not
  // a function" once app/actions/ai/shared.ts started calling it.
  resolveOpenRouterModel: (model: string) =>
    model.endsWith(':free') ? model.slice(0, -':free'.length) : model,
}));

// ── Mock agent-execution (used by non-streaming paths) ─────────
jest.mock('@/lib/ai/agent-execution', () => ({
  generateEmailDraftAgent: jest.fn(),
  generateLessonNotesAgent: jest.fn(),
  generateAssignmentAgent: jest.fn(),
  generatePostLessonSummaryAgent: jest.fn(),
  analyzeStudentProgressAgent: jest.fn(),
  generateAdminInsightsAgent: jest.fn(),
  generateChatResponseAgent: jest.fn(),
  extractAgentResult: jest.fn(),
  formatAgentError: jest.fn(),
  isAgentSuccess: jest.fn(),
}));

// ── Mock conversation actions ──────────────────────────────────
jest.mock('../ai-conversations', () => ({
  getConversation: jest.fn().mockResolvedValue({ data: null }),
  getRecentConversationSummaries: jest.fn().mockResolvedValue({ summaries: [] }),
  saveConversationMessages: jest.fn().mockResolvedValue({}),
  trackAIUsage: jest.fn().mockResolvedValue(undefined),
}));

// ── Import AFTER all mocks are set up ──────────────────────────
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import {
  generateLessonNotesStream,
  generateAssignmentStream,
  generateEmailDraftStream,
  analyzeStudentProgressStream,
  generateSongNotesStream,
  generateAdminInsightsStream,
} from '../ai';

// ── Helper: create a minimal agent spec ────────────────────────
function createMockAgentSpec(id: string) {
  return {
    id,
    name: `Test Agent ${id}`,
    description: 'Test agent',
    version: '1.0.0',
    purpose: 'Testing',
    targetUsers: ['admin', 'teacher'],
    useCases: [],
    limitations: [],
    systemPrompt: 'You are a test assistant.',
    model: 'test-model',
    temperature: 0.7,
    maxTokens: 500,
    requiredContext: [],
    optionalContext: [],
    dataAccess: { tables: [], permissions: ['read'] },
    inputValidation: {
      maxLength: 1000,
      allowedFields: Object.keys({}),
      sensitiveDataHandling: 'allow' as const,
    },
    enableLogging: true,
    enableAnalytics: true,
    successMetrics: [],
    uiConfig: { category: 'test', icon: 'Test', placement: ['inline'] },
  };
}

// ── Helper: consume async generator fully ──────────────────────
async function consumeStream(generator: AsyncGenerator<string>): Promise<string> {
  let lastChunk = '';
  for await (const chunk of generator) {
    lastChunk = chunk;
  }
  return lastChunk;
}

// ── Helper: wait for fire-and-forget saveAIGeneration ──────────
// Every fake above answers at once, so the log is written before the next turn.
const flushPromises = () => nextTurn();

// ═══════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════

describe('AI Generation Logging to ai_generations table', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    insertedRows.length = 0;

    // Default: authenticated admin
    mockRequireAIAuth.mockResolvedValue({
      id: 'test-user-id',
      profileId: 'test-profile-id',
      role: 'admin',
      email: 'admin@test.com',
    });

    // Default: streaming provider
    mockGetAIProvider.mockResolvedValue(createMockStreamingProvider());

    // Default: agent found, context prepared, messages built
    mockPrepareContext.mockResolvedValue({ currentUser: { id: 'test-user-id' } });
    mockBuildSystemPrompt.mockReturnValue('System prompt');
    mockBuildUserMessage.mockReturnValue('User message');
  });

  // ── Success logging per agent type ─────────────────────────

  const agentTestCases = [
    {
      name: 'generateLessonNotesStream',
      fn: () =>
        generateLessonNotesStream({
          studentName: 'Test Student',
          studentId: 'student-123',
          songTitle: 'Wonderwall',
          lessonFocus: 'Chord progressions',
        }),
      agentId: 'lesson-notes-assistant',
      generationType: 'lesson_notes',
      input: {
        student_name: 'Test Student',
        songs_covered: 'Wonderwall',
        lesson_topic: 'Chord progressions',
      },
    },
    {
      name: 'generateAssignmentStream',
      fn: () =>
        generateAssignmentStream({
          studentName: 'Test Student',
          studentId: 'student-123',
          skillLevel: 'beginner',
          focusArea: 'Scales',
        }),
      agentId: 'assignment-generator',
      generationType: 'assignment',
      input: {
        student_name: 'Test Student',
        student_level: 'beginner',
        assignment_focus: 'Scales',
      },
    },
    {
      name: 'generateEmailDraftStream',
      fn: () =>
        generateEmailDraftStream({
          template_type: 'lesson_reminder',
          student_name: 'Test Student',
          studentId: 'student-123',
        }),
      agentId: 'email-draft-generator',
      generationType: 'email_draft',
      input: { template_type: 'lesson_reminder', student_name: 'Test Student' },
    },
    {
      name: 'analyzeStudentProgressStream',
      fn: () =>
        analyzeStudentProgressStream({
          studentId: 'student-123',
          timePeriod: 'last_30_days',
        }),
      agentId: 'student-progress-insights',
      generationType: 'student_progress',
      input: { student_ids: ['student-123'], time_period: 'last_30_days' },
    },
    {
      name: 'generateSongNotesStream',
      fn: () =>
        generateSongNotesStream({
          title: 'Wonderwall',
          author: 'Oasis',
          level: 'beginner',
        }),
      agentId: 'song-notes-assistant',
      generationType: 'song_notes',
      input: { title: 'Wonderwall', author: 'Oasis', level: 'beginner' },
    },
    {
      name: 'generateAdminInsightsStream',
      fn: () =>
        generateAdminInsightsStream({
          totalUsers: 26,
          totalStudents: 25,
          totalTeachers: 1,
          totalLessons: 100,
          timeframe: 'last_30_days',
        }),
      agentId: 'admin-dashboard-insights',
      generationType: 'admin_insights',
      input: { total_students: 25, total_lessons: 100, analysis_period: 'last_30_days' },
    },
  ];

  describe.each(agentTestCases)('$name', ({ fn, agentId, generationType, input }) => {
    beforeEach(() => {
      const spec = createMockAgentSpec(agentId);
      spec.inputValidation.allowedFields = [
        'studentName',
        'studentId',
        'songTitle',
        'lessonFocus',
        'skillLevel',
        'focusArea',
        'template_type',
        'student_name',
        'songTitle',
        'skillsWorked',
        'challengesNoted',
        'nextSteps',
        'studentData',
        'timePeriod',
        'lessonHistory',
        'title',
        'author',
        'level',
        'key',
        'chords',
        'tempo',
        'strumming_pattern',
        'capo_fret',
        'dashboardData',
        'timeframe',
        'focusAreas',
        'lessonDuration',
      ];
      mockGetAgent.mockReturnValue(spec);
    });

    it('logs a success row to ai_generations after streaming completes', async () => {
      const content = await consumeStream(fn());
      await flushPromises();

      // Verify content was streamed
      expect(content).toBe(MOCK_STREAMED_CONTENT);

      // Verify a row was inserted into ai_generations
      expect(mockFrom).toHaveBeenCalledWith('ai_generations');
      expect(mockInsert).toHaveBeenCalledTimes(1);

      const row = insertedRows[0];
      expect(row).toMatchObject({
        profile_id: MOCK_PROFILE_ID,
        generation_type: generationType,
        agent_id: agentId,
        is_successful: true,
        input_params: input,
        output_content: MOCK_STREAMED_CONTENT,
        model_id: 'test-model',
        provider: 'mockprovider',
      });
    });
  });

  // ── Error logging ──────────────────────────────────────────

  it('logs a failure row when the provider throws an error', async () => {
    const failingProvider = {
      ...createMockStreamingProvider(),
      async *completeStream() {
        throw new Error('Model overloaded');
      },
      complete: jest.fn().mockRejectedValue(new Error('Model overloaded')),
    };
    mockGetAIProvider.mockResolvedValue(failingProvider);

    const spec = createMockAgentSpec('lesson-notes-assistant');
    spec.inputValidation.allowedFields = ['studentName'];
    mockGetAgent.mockReturnValue(spec);

    const content = await consumeStream(generateLessonNotesStream({ studentName: 'Test Student' }));
    await flushPromises();

    // Stream should yield an error message
    expect(content).toContain('Error');

    // A failure row should be logged
    expect(mockInsert).toHaveBeenCalledTimes(1);
    const row = insertedRows[0];
    expect(row).toMatchObject({
      profile_id: MOCK_PROFILE_ID,
      generation_type: 'lesson_notes',
      agent_id: 'lesson-notes-assistant',
      is_successful: false,
      error_message: 'Model overloaded',
    });
  });

  // ── Refused callers ────────────────────────────────────────

  it('logs a refused signed-in caller as a failure with the reason', async () => {
    mockRequireAIAuth.mockRejectedValue(new Error('Role not allowed'));

    const content = await consumeStream(generateLessonNotesStream({ studentName: 'Test Student' }));
    await flushPromises();

    expect(content).toContain('Role not allowed');
    expect(insertedRows).toEqual([
      expect.objectContaining({
        profile_id: MOCK_PROFILE_ID,
        is_successful: false,
        error_message: 'Role not allowed',
      }),
    ]);
  });

  it('logs nothing for a visitor without a profile', async () => {
    mockRequireAIAuth.mockRejectedValue(new Error('Authentication required'));
    jest.mocked(getUserWithRolesSSR).mockResolvedValueOnce({
      user: null,
      profileId: null,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
    } as Awaited<ReturnType<typeof getUserWithRolesSSR>>);

    const content = await consumeStream(generateLessonNotesStream({ studentName: 'Test Student' }));
    await flushPromises();

    expect(content).toContain('Authentication required');
    expect(getUserWithRolesSSR).toHaveBeenCalledTimes(1);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  // ── Agent not found ────────────────────────────────────────

  it('does NOT log when agent is not found in registry', async () => {
    mockGetAgent.mockReturnValue(undefined);

    const content = await consumeStream(generateLessonNotesStream({ studentName: 'Test Student' }));
    await flushPromises();

    expect(content).toContain('not found');
    expect(mockInsert).not.toHaveBeenCalled();
  });
});
