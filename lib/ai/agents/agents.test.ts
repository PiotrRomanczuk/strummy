/**
 * The agent registry with the real agent specifications: what gets registered,
 * who is offered which agent, and what a run returns or refuses.
 */
import { registerAllAgents, emailDraftAgent, lessonNotesAgent } from './index';
import { generateSongChordExtractionAgent } from './song-chord-extraction';
import { generateSongNormalizationAgent } from './song-normalization';
import {
  registerAgent,
  getAgent,
  getAllAgents,
  getAvailableAgents,
  hasAgent,
  unregisterAgent,
  getRegistryStats,
  executeAgent,
} from '../registry';
import { checkRateLimit } from '../rate-limiter';
import { fetchContextData } from '../registry/context-fetcher';
import type { AgentContext } from '../registry';

const mockComplete = jest.fn();

jest.mock('../provider-factory', () => ({
  getAIProvider: jest.fn(async () => ({ name: 'mock-provider', complete: mockComplete })),
}));

jest.mock('../rate-limiter', () => ({
  checkRateLimit: jest.fn(),
}));

// The database reads behind an agent's context.
jest.mock('../registry/context-fetcher', () => ({
  fetchContextData: jest.fn(),
}));

// The outside AI SDK fails here, so the song agents take their fallback through the registry.
jest.mock('../providers/vercel-ai-adapter', () => ({
  generateStructuredOutput: jest.fn().mockRejectedValue(new Error('no structured output')),
}));

const ALL_IDS = [
  'admin-dashboard-insights',
  'assignment-generator',
  'chat-assistant',
  'email-draft-generator',
  'lesson-notes-assistant',
  'lesson-transcript-draft',
  'post-lesson-summary',
  'song-chord-extraction',
  'song-normalization',
  'song-notes-assistant',
  'song-notes-enhancer',
  'student-progress-insights',
];

const idsOf = (agents: { id: string }[]) => agents.map((agent) => agent.id).sort();

const clearRegistry = () => getAllAgents().forEach((agent) => unregisterAgent(agent.id));

beforeEach(() => {
  clearRegistry();
  mockComplete.mockReset().mockResolvedValue({ success: true, content: 'Draft text' });
  jest.mocked(fetchContextData).mockReset().mockResolvedValue(null);
  jest
    .mocked(checkRateLimit)
    .mockReset()
    .mockResolvedValue({
      allowed: true,
      remaining: 100,
      resetTime: Date.now() + 60_000,
    });
});

describe('the registered agents', () => {
  beforeEach(() => registerAllAgents());

  it('registerAllAgents registers every agent of the app', () => {
    expect(idsOf(getAllAgents())).toEqual(ALL_IDS);
  });

  it('offers an admin every agent except the system one', () => {
    expect(idsOf(getAvailableAgents('admin'))).toEqual(
      ALL_IDS.filter((id) => id !== 'song-normalization')
    );
  });

  it('offers a teacher neither the school insights nor the system agent', () => {
    expect(idsOf(getAvailableAgents('teacher'))).toEqual(
      ALL_IDS.filter((id) => !['song-normalization', 'admin-dashboard-insights'].includes(id))
    );
  });

  it('offers a student no agent', () => {
    expect(getAvailableAgents('student')).toEqual([]);
  });

  it('only the chord extraction and song normalization agents declare write access', () => {
    const writers = getAllAgents().filter((agent) =>
      agent.dataAccess.permissions.includes('write')
    );

    expect(idsOf(writers)).toEqual(['song-chord-extraction', 'song-normalization']);
  });
});

describe('registry', () => {
  it('refuses to register an agent that no role may run', () => {
    expect(() => registerAgent({ ...emailDraftAgent, targetUsers: [] })).toThrow(
      'at least one target user'
    );
    expect(hasAgent(emailDraftAgent.id)).toBe(false);
  });

  it('returns a registered agent by its id and nothing for an unknown one', () => {
    registerAgent(lessonNotesAgent);

    expect(getAgent('lesson-notes-assistant')).toBe(lessonNotesAgent);
    expect(getAgent('non-existent-agent')).toBeUndefined();
  });

  it('removes an agent and says whether there was one to remove', () => {
    registerAgent(emailDraftAgent);

    expect(unregisterAgent(emailDraftAgent.id)).toBe(true);
    expect(hasAgent(emailDraftAgent.id)).toBe(false);
    expect(unregisterAgent(emailDraftAgent.id)).toBe(false);
  });

  it('counts the agents by category and by target user', () => {
    registerAllAgents();
    const stats = getRegistryStats();

    expect(stats.totalAgents).toBe(ALL_IDS.length);
    expect(stats.agentsByTargetUser).toEqual({ admin: 11, teacher: 10, system: 1 });
    expect(stats.agentsByCategory).toEqual({
      analysis: 2,
      assistant: 1,
      automation: 2,
      communication: 1,
      content: 6,
    });
  });
});

describe('running an agent', () => {
  beforeEach(() => registerAllAgents());

  const admin: Partial<AgentContext> = { userId: 'user-1', userRole: 'admin' };
  const teacher: Partial<AgentContext> = { userId: 'user-1', userRole: 'teacher' };

  // These agents take everything they need as input.
  it.each([
    ['song-notes-assistant', { title: 'Wonderwall', author: 'Oasis', chords: 'Em7 G' }],
    [
      'song-notes-enhancer',
      { title: 'Wonderwall', roughNotes: `${'slow strum, '.repeat(40)}then stop` },
    ],
    ['chat-assistant', { prompt: 'Which songs need two chords?', model: 'example/model' }],
  ])('%s sends its prompt and every input field to the model', async (id, input) => {
    const response = await executeAgent(id, input, teacher);

    expect(response.error).toBeUndefined();
    expect(response.success).toBe(true);
    expect(response.result).toEqual({ success: true, content: 'Draft text' });
    expect(response.metadata.agentId).toBe(id);
    expect(response.metadata.executionTime).toBeGreaterThanOrEqual(0);
    expect(response.analytics).toMatchObject({
      successful: true,
      requestId: expect.stringMatching(/\S/),
    });

    const [system, user] = mockComplete.mock.calls[0][0].messages;
    expect(system.content).toContain(getAgent(id)?.systemPrompt);
    for (const [field, value] of Object.entries(input)) {
      expect(user.content).toContain(`${field}: ${value}`);
    }
  });

  const longSheet = `${'Em7 G '.repeat(1300)}last line`;

  it('song-chord-extraction accepts a long chord sheet, within its limit of 8000', async () => {
    const response = await executeAgent(
      'song-chord-extraction',
      { title: 'Wonderwall', chordSheetText: longSheet },
      teacher
    );

    expect(response.error).toBeUndefined();
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  // Every input value is cut at 5000 characters on the way into the prompt.
  it.failing('sends the model the end of a chord sheet the agent accepts', async () => {
    await executeAgent(
      'song-chord-extraction',
      { title: 'Wonderwall', chordSheetText: longSheet },
      teacher
    );

    expect(mockComplete.mock.calls[0][0].messages[1].content).toContain('last line');
  });

  it('refuses an unknown agent', async () => {
    const response = await executeAgent('non-existent-agent', {}, admin);

    expect(response.success).toBe(false);
    expect(response.error?.code).toBe('AGENT_NOT_FOUND');
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('refuses a role the agent is not for, without calling the model', async () => {
    const response = await executeAgent(
      'song-notes-assistant',
      { title: 'Wonderwall' },
      { userId: 'user-1', userRole: 'student' }
    );

    expect(response.success).toBe(false);
    expect(response.error?.message).toContain("User role 'student' not permitted");
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('refuses an input field the agent does not accept', async () => {
    const response = await executeAgent('song-notes-assistant', { password: 'x' }, teacher);

    expect(response.success).toBe(false);
    expect(response.error?.message).toContain("Input field 'password' is not allowed");
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('refuses a caller over the rate limit and says when to retry', async () => {
    jest.mocked(checkRateLimit).mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetTime: Date.now() + 30_000,
      retryAfter: 30,
    });

    const response = await executeAgent('song-notes-assistant', { title: 'Wonderwall' }, teacher);

    expect(checkRateLimit).toHaveBeenCalledWith('user-1', 'teacher', 'song-notes-assistant');
    expect(response.success).toBe(false);
    expect(response.error?.message).toContain('try again in 30 seconds');
    expect(mockComplete).not.toHaveBeenCalled();
  });

  describe('a record from the database that cannot be read', () => {
    const notes = { student_name: 'Test Student' };
    const failFor = (broken: (key: string) => boolean) =>
      jest.mocked(fetchContextData).mockImplementation(async (key) => {
        if (broken(key)) throw new Error('no connection');
        return null;
      });

    it('stops the run when the agent needs it, without calling the model', async () => {
      failFor((key) => key === 'currentUser');

      const response = await executeAgent('lesson-notes-assistant', notes, teacher);

      expect(response.success).toBe(false);
      expect(response.error).toEqual({
        code: 'CONTEXT_ERROR',
        message: "Failed to fetch required context 'currentUser': no connection",
      });
      expect(mockComplete).not.toHaveBeenCalled();
    });

    it('does not stop the run when it would only have helped', async () => {
      failFor((key) => key !== 'currentUser');

      const response = await executeAgent('lesson-notes-assistant', notes, teacher);

      expect(response.success).toBe(true);
      expect(mockComplete).toHaveBeenCalledTimes(1);
    });
  });

  // No caller shows this draft today: the actions answer with the error alone.
  it('a failed run carries a draft to fill in by hand, marked as a fallback', async () => {
    mockComplete.mockRejectedValue(new Error('provider down'));

    const response = await executeAgent(
      'lesson-notes-assistant',
      { student_name: 'Test Student' },
      teacher
    );

    expect(response.success).toBe(false);
    expect(response.error?.message).toBe('provider down');
    expect(response.result).toEqual({
      content: expect.stringContaining('Please fill in manually'),
      isFallback: true,
    });
  });

  it('says how many tokens the answer used', async () => {
    mockComplete.mockResolvedValue({
      success: true,
      content: 'Draft text',
      usage: { total_tokens: 42 },
    });

    const response = await executeAgent('song-notes-assistant', { title: 'Wonderwall' }, teacher);

    expect(response.metadata.tokensUsed).toBe(42);
  });

  // The registry derives the code from the message text, and these two messages do not match it.
  it.failing('reports a role refusal as PERMISSION_DENIED', async () => {
    const response = await executeAgent(
      'song-notes-assistant',
      { title: 'Wonderwall' },
      { userId: 'user-1', userRole: 'student' }
    );

    expect(response.error?.code).toBe('PERMISSION_DENIED');
  });

  it.failing('reports a rate limit refusal as RATE_LIMITED', async () => {
    jest.mocked(checkRateLimit).mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetTime: Date.now() + 30_000,
      retryAfter: 30,
    });

    const response = await executeAgent('song-notes-assistant', { title: 'Wonderwall' }, teacher);

    expect(response.error?.code).toBe('RATE_LIMITED');
  });
});

describe('the fallback of the song agents when structured output fails', () => {
  const answer = (data: object) =>
    mockComplete.mockResolvedValue({ success: true, content: JSON.stringify(data) });

  // The fallback sends `userInput`, a field the agent does not accept.
  it.failing('reads a chord sheet', async () => {
    answer({ capoFret: 2 });

    await expect(
      generateSongChordExtractionAgent({ title: 'Wonderwall', chordSheetText: 'Capo 2\nEm7 G' })
    ).resolves.toMatchObject({ success: true, data: { capoFret: 2 } });
  });

  // As above, and the agent is for the `system` role while the fallback runs as an admin.
  it.failing('normalizes a song', async () => {
    answer({ normalizedTitle: 'Wonderwall' });

    await expect(
      generateSongNormalizationAgent({ title: 'wonderwal', artist: 'oasis' })
    ).resolves.toMatchObject({ success: true, data: { normalizedTitle: 'Wonderwall' } });
  });
});

describe('the student records an agent puts into its prompt', () => {
  beforeEach(() => registerAllAgents());

  const lessons = (count: number) =>
    Array.from({ length: count }, () => ({
      scheduled_at: '2026-03-05T12:00:00Z',
      status: 'completed',
    }));

  // What the database reads return, by context key. The numbers of rows differ, so that one
  // list cannot stand in for another.
  const records: Record<string, unknown> = {
    currentStudent: { full_name: 'Test Student' },
    recentLessons: lessons(5),
    studentLessons: lessons(2),
    studentAssignments: [{ status: 'completed' }, { status: 'active' }, { status: 'active' }],
    studentRepertoire: [{ title: 'Blackbird', status: 'learning' }],
    studentSkillProfile: 'chords: G (mastered)',
    assignmentSong: { title: 'Blackbird' },
    lessonDetails: { notes: 'worked on barre chords' },
  };

  const NAME = 'Student: Test Student';
  const LESSONS = '2 lessons on record';
  const ASSIGNMENTS = '3 assignments total (1 completed, 2 active/pending)';
  const REPERTOIRE = 'Learning: Blackbird';
  const SKILLS = 'chords: G (mastered)';

  beforeEach(() => {
    jest.mocked(fetchContextData).mockImplementation(async (key) => records[key] ?? null);
  });

  const runForStudent = async (id: string, input: Record<string, string>) => {
    const response = await executeAgent(id, input, {
      userId: 'user-1',
      userRole: 'teacher',
      entityId: 'student-1',
      entityType: 'student',
    });
    expect(response.error).toBeUndefined();
    return mockComplete.mock.calls[0][0].messages[0].content as string;
  };

  const named = { student_name: 'Test Student' };

  it.each([
    ['lesson-notes-assistant', named, [NAME, LESSONS]],
    ['email-draft-generator', named, [NAME, LESSONS, ASSIGNMENTS]],
    [
      'assignment-generator',
      named,
      [NAME, ASSIGNMENTS, REPERTOIRE, SKILLS, '{"title":"Blackbird"}'],
    ],
    ['post-lesson-summary', named, [NAME, LESSONS, REPERTOIRE, SKILLS, 'worked on barre chords']],
    ['student-progress-insights', { time_period: '30_days' }, [LESSONS, ASSIGNMENTS, REPERTOIRE]],
  ])('%s tells the model about the chosen student', async (id, input, expected) => {
    const prompt = await runForStudent(id, input);

    for (const line of expected) expect(prompt).toContain(line);
    expect(fetchContextData).toHaveBeenCalledWith(
      'currentUser',
      expect.objectContaining({ entityId: 'student-1', entityType: 'student' })
    );
  });

  // The summary reads `date` and `created_at`; the lesson rows carry `scheduled_at`.
  it.failing('tells the model when the last lesson was', async () => {
    const prompt = await runForStudent('lesson-notes-assistant', named);

    expect(prompt).toContain('Most recent: Mar 5, 2026');
  });
});
