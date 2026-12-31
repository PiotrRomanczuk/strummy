import { notifyTeacherOfCompletion } from '@/lib/services/assignment-completion-notifier';
import { submitChordQuizSession } from '../chord-quiz';

jest.mock('@/lib/services/assignment-completion-notifier', () => ({
  notifyTeacherOfCompletion: jest.fn(),
}));

const mockGetUserWithRolesSSR = jest.fn(() => Promise.resolve({}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => {
    const res = await mockGetUserWithRolesSSR();
    return {
      user: res.user !== undefined ? res.user : { id: 'student-uuid-123' },
      profileId: res.profileId !== undefined ? res.profileId : 'student-uuid-123',
      isDevelopment: res.isDevelopment ?? false,
    };
  },
}));

jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}));

const mockGetUser = jest.fn();
/** The answers sent for storing; `mockStoredIds` picks the ones that were new. */
const mockInsert = jest.fn();
const mockStoredIds = jest.fn((ids: string[]) => ids);
const mockAttempts = {
  upsert: (rows: Array<{ id: string }>, options: unknown) => ({
    select: async () => {
      const { error } = await mockInsert(rows, options);
      if (error) return { data: null, error };
      return { data: mockStoredIds(rows.map((row) => row.id)).map((id) => ({ id })), error: null };
    },
  }),
};
const mockUpsert = jest.fn();
const mockSelect = jest.fn();
const mockRpc = jest.fn();
/** The homework row a drill belongs to, as read before the drill completes it. */
const mockHomework = jest.fn();

// Chainable mock: from('chord_quiz_attempts') → upsert + select; from('chord_srs') → select/upsert chain
const mockFrom = jest.fn((table: string) => {
  if (table === 'chord_srs') {
    const chain = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn(() => Promise.resolve({ data: [], error: null })),
      upsert: mockUpsert,
    };
    return chain;
  }
  return { ...mockAttempts, select: mockSelect };
});

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      auth: { getUser: mockGetUser },
      from: mockFrom,
      rpc: mockRpc,
    })
  ),
}));

const STUDENT_ID = 'student-uuid-123';
const validAttempt = {
  id: '11111111-1111-4111-8111-111111111111',
  chord_id: 'C',
  selected_answer: 'C',
  is_correct: true,
  response_time_ms: 800,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser.mockResolvedValue({
    data: { user: { id: STUDENT_ID } },
    error: null,
  });
  mockInsert.mockResolvedValue({ error: null });
  mockUpsert.mockResolvedValue({ error: null });
  // Reset mockFrom to its default table-routing implementation
  mockFrom.mockImplementation((table: string) => {
    if (table === 'chord_srs') {
      return {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        in: jest.fn(() => Promise.resolve({ data: [], error: null })),
        upsert: mockUpsert,
      };
    }
    return { ...mockAttempts, select: mockSelect };
  });
});

describe('submitChordQuizSession', () => {
  it('answers a code when nobody is signed in', async () => {
    mockGetUserWithRolesSSR.mockResolvedValueOnce({ user: null, profileId: '' });
    const result = await submitChordQuizSession([validAttempt]);
    expect(result).toEqual({ error: 'signed_out' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('blocks mutations from the test account in development', async () => {
    mockGetUserWithRolesSSR.mockResolvedValueOnce({ isDevelopment: true });
    const result = await submitChordQuizSession([validAttempt]);
    expect(result).toEqual({ error: 'demo_account' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('rejects an empty session payload', async () => {
    const result = await submitChordQuizSession([]);
    expect(result).toEqual({ error: 'invalid' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('rejects malformed input', async () => {
    const result = await submitChordQuizSession([{ chord_id: '' }]);
    expect(result).toEqual({ error: 'invalid' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('inserts attempts with student_id derived from the session, not the input', async () => {
    const result = await submitChordQuizSession([
      { ...validAttempt, /* hostile */ student_id: 'hijack-id' },
    ]);
    expect(result).toEqual({ success: true, inserted: 1 });
    expect(mockFrom).toHaveBeenCalledWith('chord_quiz_attempts');
    const rows = [
      {
        id: validAttempt.id,
        student_id: STUDENT_ID,
        chord_id: validAttempt.chord_id,
        selected_answer: validAttempt.selected_answer,
        is_correct: validAttempt.is_correct,
        response_time_ms: validAttempt.response_time_ms,
      },
    ];
    expect(mockInsert).toHaveBeenCalledWith(rows, { onConflict: 'id', ignoreDuplicates: true });
  });

  it('persists null when response_time_ms is omitted', async () => {
    const { response_time_ms, ...rest } = validAttempt;
    void response_time_ms;
    await submitChordQuizSession([rest]);
    expect(mockInsert.mock.calls[0][0]).toEqual([
      expect.objectContaining({ response_time_ms: null }),
    ]);
  });

  it('reports the row count when a multi-attempt session succeeds', async () => {
    const session = Array.from({ length: 5 }, (_, i) => ({
      ...validAttempt,
      id: `${i}1111111-1111-4111-8111-111111111111`,
    }));
    const result = await submitChordQuizSession(session);
    expect(result).toEqual({ success: true, inserted: 5 });
  });

  it('answers a code, not the words of the database, when insert fails', async () => {
    mockInsert.mockResolvedValueOnce({
      error: { message: 'permission denied' },
    });
    const result = await submitChordQuizSession([validAttempt]);
    expect(result).toEqual({ error: 'save_failed' });
  });

  it('moves the repetition schedule only for answers that were not stored before', async () => {
    const second = { ...validAttempt, id: '21111111-1111-4111-8111-111111111111', chord_id: 'G' };
    mockStoredIds.mockReturnValueOnce([second.id]);
    expect(await submitChordQuizSession([validAttempt, second])).toEqual({
      success: true,
      inserted: 1,
    });
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockUpsert.mock.calls[0][0]).toEqual([expect.objectContaining({ chord_id: 'G' })]);
  });

  it('leaves the schedule alone when the whole round was stored before', async () => {
    mockStoredIds.mockReturnValueOnce([]);
    expect(await submitChordQuizSession([validAttempt])).toEqual({ success: true, inserted: 0 });
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});

describe('submitChordQuizSession for a homework drill', () => {
  const DRILL_ID = '423e4567-e89b-12d3-a456-426614174333';
  const homework = {
    id: DRILL_ID,
    title: 'Zmiana C–G',
    teacher_id: 'teacher-1',
    student_id: STUDENT_ID,
    status: 'not_started',
  };
  const attempts = [
    validAttempt,
    {
      ...validAttempt,
      id: '21111111-1111-4111-8111-111111111111',
      selected_answer: 'G',
      is_correct: false,
    },
  ];

  beforeEach(() => {
    mockRpc.mockResolvedValue({ error: null });
    mockHomework.mockResolvedValue({ data: homework, error: null });
    mockSelect.mockReturnValue({ eq: () => ({ maybeSingle: () => mockHomework() }) });
  });

  it('records the score and tells the teacher that the homework is done', async () => {
    expect(await submitChordQuizSession(attempts, DRILL_ID)).toEqual({
      success: true,
      inserted: 2,
    });
    expect(mockRpc).toHaveBeenCalledWith('student_complete_chord_drill', {
      p_assignment_id: DRILL_ID,
      p_score: 1,
      p_total: 2,
    });
    expect(notifyTeacherOfCompletion).toHaveBeenCalledTimes(1);
    expect(notifyTeacherOfCompletion).toHaveBeenCalledWith(homework);
  });

  it.each([
    [
      'another round of a finished drill',
      { data: { ...homework, status: 'completed' }, error: null },
    ],
    ['homework that cannot be read', { data: null, error: { code: '57014', message: 'timeout' } }],
  ])('records %s without telling the teacher', async (_what, answer) => {
    mockHomework.mockResolvedValue(answer);
    expect(await submitChordQuizSession(attempts, DRILL_ID)).toEqual({
      success: true,
      inserted: 2,
    });
    expect(mockRpc).toHaveBeenCalled();
    expect(notifyTeacherOfCompletion).not.toHaveBeenCalled();
  });

  it('returns the refusal and tells nobody when the drill cannot be completed', async () => {
    mockRpc.mockResolvedValue({ error: { code: '23514', message: 'cancelled assignment' } });
    expect(await submitChordQuizSession(attempts, DRILL_ID)).toEqual({
      error: 'drill_closed',
    });
    expect(notifyTeacherOfCompletion).not.toHaveBeenCalled();
  });

  it('writes only the stamp when the answers are already stored', async () => {
    mockStoredIds.mockReturnValueOnce([]);
    expect(await submitChordQuizSession(attempts, DRILL_ID)).toEqual({
      success: true,
      inserted: 0,
    });
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledWith('student_complete_chord_drill', expect.anything());
  });

  it('refuses a drill reference that is not an id', async () => {
    expect(await submitChordQuizSession(attempts, 'drill-1')).toEqual({
      error: 'drill_missing',
    });
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
