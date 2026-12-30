import {
  getLessonAssignments,
  getLessonContinuity,
  getLessonDetail,
  getLessonHistory,
  getLessonSongHistory,
} from '../lesson-detail-queries';

const mockWarn = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    warn: (...args: unknown[]) => mockWarn(...args),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

const mockFrom = jest.fn();
const mockEq = jest.fn();
const mockNeq = jest.fn();
const mockIs = jest.fn();
const mockOrder = jest.fn();
const mockLimit = jest.fn();
const mockSingle = jest.fn();
const mockIn = jest.fn();
const mockLt = jest.fn();

/**
 * Results for queries awaited straight off the builder. The three functions in
 * this module end on different methods — .single(), .order() and .limit() — so
 * the mock mirrors the real PostgREST builder, which is a thenable that
 * resolves whenever it is awaited regardless of the trailing call.
 */
const mockChainResults: { data: unknown; error: unknown }[] = [];

type Chain = {
  select: (...args: unknown[]) => Chain;
  eq: (col: string, val: unknown) => Chain;
  neq: (col: string, val: unknown) => Chain;
  is: (col: string, val: unknown) => Chain;
  order: (col: string, opts?: unknown) => Chain;
  limit: (n: number) => Chain;
  in: (col: string, vals: unknown[]) => Chain;
  lt: (col: string, val: unknown) => Chain;
  single: () => unknown;
  then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => unknown;
};

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: (table: string) => {
        mockFrom(table);
        const chain: Chain = {
          select: () => chain,
          eq: (col, val) => {
            mockEq(col, val);
            return chain;
          },
          neq: (col, val) => {
            mockNeq(col, val);
            return chain;
          },
          is: (col, val) => {
            mockIs(col, val);
            return chain;
          },
          order: (col, opts) => {
            mockOrder(col, opts);
            return chain;
          },
          limit: (n) => {
            mockLimit(n);
            return chain;
          },
          in: (col, vals) => {
            mockIn(col, vals);
            return chain;
          },
          lt: (col, val) => {
            mockLt(col, val);
            return chain;
          },
          single: () => mockSingle(),
          then: (resolve, reject) =>
            Promise.resolve(mockChainResults.shift() ?? { data: null, error: null }).then(
              resolve,
              reject
            ),
        };
        return chain;
      },
    })
  ),
}));

const baseLesson = {
  id: 'l1',
  scheduled_at: '2026-07-20T10:00:00Z',
  status: 'SCHEDULED',
  absence_billable: false,
  title: 'Fingerpicking basics',
  notes: 'Bring the capo',
  teacher_id: 't1',
  student_id: 's1',
};

describe('getLessonDetail', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainResults.length = 0;
  });

  it('maps a full lesson with joins as arrays and mixed songs', async () => {
    mockSingle.mockResolvedValue({
      data: {
        ...baseLesson,
        lesson_teacher_number: 7,
        duration_minutes: 45,
        format: 'in_person',
        teacher: [{ full_name: 'Sarah', avatar_color: '#2f4858' }],
        student: [
          {
            full_name: 'Emma',
            email: 'emma@x.com',
            skill_level: 'beginner',
            avatar_color: '#c08a3e',
          },
        ],
        lesson_songs: [
          {
            song_id: 'sg1',
            status: 'started',
            notes: 'Clean up the bridge',
            songs: { title: 'Song A', author: 'AC/DC', key: 'A', release_year: 1979 },
          },
          { song_id: 'sg2', status: null, songs: [{ title: 'Song B', author: null, key: null }] },
          { song_id: 'sg3', status: 'mastered', songs: null },
          { song_id: 'sg4', status: 'mastered', songs: [] },
        ],
      },
      error: null,
    });

    const detail = await getLessonDetail('l1');

    expect(mockEq).toHaveBeenCalledWith('id', 'l1');
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null);
    expect(detail).toEqual({
      id: 'l1',
      scheduledAt: '2026-07-20T10:00:00Z',
      status: 'SCHEDULED',
      isAbsenceBillable: false,
      title: 'Fingerpicking basics',
      notes: 'Bring the capo',
      durationMinutes: 45,
      format: 'in_person',
      teacherId: 't1',
      teacherName: 'Sarah',
      studentId: 's1',
      studentName: 'Emma',
      summary: null,
      summarySentAt: null,
      isSummaryDraft: false,
      studentEmail: 'emma@x.com',
      studentLevel: 'beginner',
      studentColor: '#c08a3e',
      teacherColor: '#2f4858',
      lessonTeacherNumber: 7,
      songs: [
        {
          songId: 'sg1',
          title: 'Song A',
          author: 'AC/DC',
          key: 'A',
          status: 'started',
          notes: 'Clean up the bridge',
          releaseYear: 1979,
        },
        {
          songId: 'sg2',
          title: 'Song B',
          author: null,
          key: null,
          status: null,
          notes: null,
          releaseYear: null,
        },
      ],
    });
  });

  it('maps a sparse lesson with null joins and no songs', async () => {
    mockSingle.mockResolvedValue({
      data: {
        ...baseLesson,
        title: null,
        notes: null,
        teacher: null,
        student: null,
        lesson_songs: null,
      },
      error: null,
    });

    const detail = await getLessonDetail('l1');

    expect(detail).toEqual({
      id: 'l1',
      scheduledAt: '2026-07-20T10:00:00Z',
      status: 'SCHEDULED',
      isAbsenceBillable: false,
      title: null,
      notes: null,
      durationMinutes: null,
      format: null,
      teacherId: 't1',
      teacherName: null,
      studentId: 's1',
      studentName: null,
      summary: null,
      summarySentAt: null,
      isSummaryDraft: false,
      studentEmail: null,
      studentLevel: null,
      studentColor: null,
      teacherColor: null,
      lessonTeacherNumber: null,
      songs: [],
    });
  });

  const DRAFT = { body: 'Szkic', updated_at: '2026-07-20T15:00:00Z' };
  it.each([
    ['a draft', { lesson_summary_drafts: DRAFT }, 'Szkic', true],
    [
      'a draft written after an earlier text was sent',
      {
        lesson_summary_drafts: DRAFT,
        summary: 'Wysłane',
        summary_generated_at: '2026-07-20T12:00:00Z',
        summary_sent_at: '2026-07-20T12:00:00Z',
      },
      'Szkic',
      true,
    ],
    [
      'a sent text from a draft older than it',
      {
        lesson_summary_drafts: DRAFT,
        summary: 'Wysłane później',
        summary_generated_at: '2026-07-20T18:00:00Z',
        summary_sent_at: '2026-07-20T18:00:01Z',
      },
      'Wysłane później',
      false,
    ],
    [
      'the text as it was sent',
      {
        summary: 'Wysłane',
        summary_generated_at: '2026-07-20T12:00:00Z',
        summary_sent_at: '2026-07-20T12:00:00Z',
      },
      'Wysłane',
      false,
    ],
    [
      'a sent text from before its last edit was recorded',
      { summary: 'Wysłane', summary_generated_at: null, summary_sent_at: '2026-07-20T12:00:00Z' },
      'Wysłane',
      false,
    ],
    [
      'an older row whose text changed after it was sent',
      {
        summary: 'Zmienione',
        summary_generated_at: '2026-07-20T12:00:01Z',
        summary_sent_at: '2026-07-20T12:00:00Z',
      },
      'Zmienione',
      true,
    ],
  ])('tells %s from what the student was sent', async (_what, message, summary, isDraft) => {
    mockSingle.mockResolvedValue({ data: { ...baseLesson, ...message }, error: null });
    expect(await getLessonDetail('l1')).toMatchObject({ summary, isSummaryDraft: isDraft });
  });

  it('returns null without warning for a not-found error (PGRST116)', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: 'no rows', code: 'PGRST116' } });

    expect(await getLessonDetail('missing')).toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('warns and returns null for other errors', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: 'boom', code: '500' } });

    expect(await getLessonDetail('l1')).toBeNull();
    expect(mockWarn).toHaveBeenCalledWith('[lesson-detail-queries] error', {
      error: 'boom',
      code: '500',
    });
  });
});

/** Homework attached to a lesson — the detail page's Homework card. */
describe('getLessonAssignments', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainResults.length = 0;
  });

  it('maps assignments and filters to the lesson, soonest due first', async () => {
    mockChainResults.push({
      data: [
        { id: 'a1', title: 'Practice bar chords', due_date: '2026-08-01', status: 'in_progress' },
        { id: 'a2', title: 'Learn the bridge', due_date: null, status: null },
      ],
      error: null,
    });

    const rows = await getLessonAssignments('l1');

    expect(mockFrom).toHaveBeenCalledWith('assignments');
    expect(mockEq).toHaveBeenCalledWith('lesson_id', 'l1');
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null);
    expect(mockOrder).toHaveBeenCalledWith('due_date', { ascending: true, nullsFirst: false });
    expect(rows).toEqual([
      { id: 'a1', title: 'Practice bar chords', dueDate: '2026-08-01', status: 'in_progress' },
      // an assignment with no persisted status reads as not started
      { id: 'a2', title: 'Learn the bridge', dueDate: null, status: 'not_started' },
    ]);
  });

  it('returns [] and warns on a query error', async () => {
    mockChainResults.push({ data: null, error: { message: 'boom', code: '42P01' } });

    expect(await getLessonAssignments('l1')).toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith('[lesson-detail-queries] assignments error', {
      error: 'boom',
      code: '42P01',
    });
  });

  it('returns [] without warning when the payload is null', async () => {
    mockChainResults.push({ data: null, error: null });

    expect(await getLessonAssignments('l1')).toEqual([]);
    expect(mockWarn).not.toHaveBeenCalled();
  });
});

/** Previous lessons with the same student — the detail page's Continuity card. */
describe('getLessonContinuity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainResults.length = 0;
  });

  it('maps recent lessons, excluding the current one', async () => {
    mockChainResults.push({
      data: [
        {
          id: 'l0',
          lesson_teacher_number: 6,
          scheduled_at: '2026-07-13T10:00:00Z',
          title: 'Last week',
          notes: 'Worked on the intro',
          status: 'COMPLETED',
        },
        {
          id: 'l-2',
          lesson_teacher_number: null,
          scheduled_at: '2026-07-06T10:00:00Z',
          title: null,
          notes: null,
          status: null,
        },
      ],
      error: null,
    });

    const rows = await getLessonContinuity('s1', 'l1', '2026-07-20T10:00:00Z');

    expect(mockFrom).toHaveBeenCalledWith('lessons');
    expect(mockEq).toHaveBeenCalledWith('student_id', 's1');
    expect(mockNeq).toHaveBeenCalledWith('id', 'l1');
    expect(mockLt).toHaveBeenCalledWith('scheduled_at', '2026-07-20T10:00:00Z');
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null);
    expect(mockOrder).toHaveBeenCalledWith('scheduled_at', { ascending: false });
    expect(mockLimit).toHaveBeenCalledWith(3);
    expect(rows).toEqual([
      {
        id: 'l0',
        lessonTeacherNumber: 6,
        scheduledAt: '2026-07-13T10:00:00Z',
        title: 'Last week',
        notes: 'Worked on the intro',
        status: 'COMPLETED',
      },
      {
        id: 'l-2',
        lessonTeacherNumber: null,
        scheduledAt: '2026-07-06T10:00:00Z',
        title: null,
        notes: null,
        status: 'SCHEDULED',
      },
    ]);
  });

  it('honours an explicit limit', async () => {
    mockChainResults.push({ data: [], error: null });
    await getLessonContinuity('s1', 'l1', '2026-07-20T10:00:00Z', 10);
    expect(mockLimit).toHaveBeenCalledWith(10);
  });

  it('returns [] and warns on a query error', async () => {
    mockChainResults.push({ data: null, error: { message: 'nope', code: '500' } });

    expect(await getLessonContinuity('s1', 'l1', '2026-07-20T10:00:00Z')).toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith('[lesson-detail-queries] continuity error', {
      error: 'nope',
      code: '500',
    });
  });

  it('returns [] without warning when the payload is null', async () => {
    mockChainResults.push({ data: null, error: null });

    expect(await getLessonContinuity('s1', 'l1', '2026-07-20T10:00:00Z')).toEqual([]);
    expect(mockWarn).not.toHaveBeenCalled();
  });
});

describe('getLessonHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainResults.length = 0;
  });

  it('labels a created entry and a status change, normalizing underscores', async () => {
    mockChainResults.push({
      data: [
        {
          id: 'h1',
          change_type: 'created',
          previous_data: null,
          new_data: { status: 'SCHEDULED' },
          changed_at: '2026-07-20T10:00:00Z',
        },
        {
          id: 'h2',
          change_type: 'status_changed',
          previous_data: { status: 'SCHEDULED' },
          new_data: { status: 'in_progress' },
          changed_at: '2026-07-21T10:00:00Z',
        },
      ],
      error: null,
    });

    const rows = await getLessonHistory('l1');

    expect(mockFrom).toHaveBeenCalledWith('lesson_history');
    expect(mockEq).toHaveBeenCalledWith('lesson_id', 'l1');
    expect(mockOrder).toHaveBeenCalledWith('changed_at', { ascending: false });
    expect(mockLimit).toHaveBeenCalledWith(10);
    expect(rows).toEqual([
      {
        id: 'h1',
        changeType: 'created',
        label: 'Created',
        changedAt: '2026-07-20T10:00:00Z',
        previousData: null,
        newData: { status: 'SCHEDULED' },
      },
      {
        id: 'h2',
        changeType: 'status_changed',
        label: 'Status changed to in progress',
        changedAt: '2026-07-21T10:00:00Z',
        previousData: { status: 'SCHEDULED' },
        newData: { status: 'in_progress' },
      },
    ]);
  });

  it('falls back to a humanized change type when there is no status on the new data', async () => {
    mockChainResults.push({
      data: [
        {
          id: 'h3',
          change_type: 'notes_updated',
          previous_data: null,
          new_data: null,
          changed_at: '2026-07-22T10:00:00Z',
        },
      ],
      error: null,
    });

    const rows = await getLessonHistory('l1');

    expect(rows[0].label).toBe('notes updated');
  });

  it('returns [] and warns on a query error', async () => {
    mockChainResults.push({ data: null, error: { message: 'nope', code: '500' } });

    expect(await getLessonHistory('l1')).toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith('[lesson-detail-queries] history error', {
      error: 'nope',
      code: '500',
    });
  });

  it('returns [] without warning when the payload is null', async () => {
    mockChainResults.push({ data: null, error: null });

    expect(await getLessonHistory('l1')).toEqual([]);
    expect(mockWarn).not.toHaveBeenCalled();
  });
});

/** Earlier lessons' take on each song — the "History" lines on the detail page. */
describe('getLessonSongHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainResults.length = 0;
  });

  it('returns an empty map without querying when there are no songs', async () => {
    expect(await getLessonSongHistory('s1', [], '2026-07-20T10:00:00Z')).toEqual({});
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('scopes to the student, live lessons before the cut-off, and the given songs', async () => {
    mockChainResults.push({ data: [], error: null });

    await getLessonSongHistory('s1', ['sg1', 'sg2'], '2026-07-20T10:00:00Z');

    expect(mockFrom).toHaveBeenCalledWith('lesson_songs');
    expect(mockIn).toHaveBeenCalledWith('song_id', ['sg1', 'sg2']);
    expect(mockEq).toHaveBeenCalledWith('lesson.student_id', 's1');
    expect(mockIs).toHaveBeenCalledWith('lesson.deleted_at', null);
    expect(mockLt).toHaveBeenCalledWith('lesson.scheduled_at', '2026-07-20T10:00:00Z');
  });

  it('groups by song, newest first, capped at three entries per song', async () => {
    const row = (song: string, date: string, status: string | null, notes: string | null) => ({
      song_id: song,
      status,
      notes,
      lesson: { scheduled_at: date, student_id: 's1', deleted_at: null },
    });
    mockChainResults.push({
      data: [
        row('sg1', '2026-06-01T10:00:00Z', 'started', 'Slow tempo'),
        row('sg1', '2026-07-01T10:00:00Z', 'remembered', null),
        row('sg1', '2026-05-01T10:00:00Z', 'to_learn', null),
        row('sg1', '2026-04-01T10:00:00Z', 'to_learn', 'Too old to show'),
        // Array-shaped join, as PostgREST sometimes returns it.
        { ...row('sg2', '', null, null), lesson: [{ scheduled_at: '2026-06-15T10:00:00Z' }] },
        // A row whose join came back empty is skipped.
        { song_id: 'sg3', status: null, notes: null, lesson: null },
      ],
      error: null,
    });

    const history = await getLessonSongHistory('s1', ['sg1', 'sg2', 'sg3'], '2026-07-20T10:00:00Z');

    expect(history.sg1).toEqual([
      { date: '2026-07-01T10:00:00Z', status: 'remembered', notes: null },
      { date: '2026-06-01T10:00:00Z', status: 'started', notes: 'Slow tempo' },
      { date: '2026-05-01T10:00:00Z', status: 'to_learn', notes: null },
    ]);
    expect(history.sg2).toEqual([{ date: '2026-06-15T10:00:00Z', status: null, notes: null }]);
    expect(history.sg3).toBeUndefined();
  });

  it('returns an empty map for a null payload without an error', async () => {
    mockChainResults.push({ data: null, error: null });
    expect(await getLessonSongHistory('s1', ['sg1'], '2026-07-20T10:00:00Z')).toEqual({});
  });

  it('warns and returns an empty map on error', async () => {
    mockChainResults.push({ data: null, error: { message: 'boom' } });

    expect(await getLessonSongHistory('s1', ['sg1'], '2026-07-20T10:00:00Z')).toEqual({});
    expect(mockWarn).toHaveBeenCalledWith('[lesson-detail-queries] song history error', {
      error: 'boom',
    });
  });
});
