import {
  getStudentLatestNote,
  getStudentPracticeHistory,
  getStudentUpcomingLessons,
} from './parent-health-queries';

const mockWarn = jest.fn();

jest.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => mockWarn(...a), error: jest.fn(), info: jest.fn() },
}));

type Result = { data: unknown; error: { message: string } | null };
type Call = { method: string; args: unknown[] };

let result: Result;
let calls: Call[];

/** Records every builder call; awaiting it (or `maybeSingle`) yields the configured result. */
function recordingChain() {
  const chain: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown) => resolve(result),
  };
  for (const method of ['select', 'eq', 'is', 'gte', 'lte', 'not', 'neq', 'order', 'limit']) {
    chain[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return chain;
    };
  }
  chain.maybeSingle = async () => result;
  return chain;
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => recordingChain() }),
}));

const ok = (data: unknown): Result => ({ data, error: null });
const callsOf = (method: string) => calls.filter((c) => c.method === method).map((c) => c.args);

beforeEach(() => {
  jest.clearAllMocks();
  result = ok([]);
  calls = [];
});

describe('getStudentPracticeHistory — window and bucketing', () => {
  const now = new Date('2026-03-29T00:30:00Z');

  it('returns seven empty days for a child who never practised', async () => {
    const days = await getStudentPracticeHistory('c1', now);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.minutes === 0 && !d.hasPractice)).toBe(true);
    expect(days[6].date).toBe('2026-03-29');
    expect(days[0].date).toBe('2026-03-23');
  });

  it('asks from no later than midnight in Warsaw six days back', async () => {
    await getStudentPracticeHistory('c1', now);
    // 23:00 UTC on the 22nd in winter; the query starts an hour earlier, enough for summer too.
    expect(callsOf('gte')[0]).toEqual(['created_at', '2026-03-22T22:00:00.000Z']);
    expect(callsOf('eq')[0]).toEqual(['student_id', 'c1']);
  });

  it('crosses the year end', async () => {
    const days = await getStudentPracticeHistory('c1', new Date('2027-01-02T12:00:00Z'));
    expect(days.map((d) => d.date)).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('includes the leap day', async () => {
    const days = await getStudentPracticeHistory('c1', new Date('2028-03-02T12:00:00Z'));
    expect(days.map((d) => d.date)).toContain('2028-02-29');
  });

  it('honours a custom window of one day', async () => {
    const days = await getStudentPracticeHistory('c1', now, 1);
    expect(days).toHaveLength(1);
    expect(callsOf('gte')[0]).toEqual(['created_at', '2026-03-28T22:00:00.000Z']);
  });

  it('counts a session for the day on the clock in Warsaw, like the child sees it', async () => {
    result = ok([
      { created_at: '2026-03-27T22:30:00Z', duration_minutes: 5, songs: null }, // 23:30 on the 27th
      { created_at: '2026-03-27T23:30:00Z', duration_minutes: 7, songs: null }, // 00:30 on the 28th
      { created_at: '2026-03-22T22:30:00Z', duration_minutes: 90, songs: null }, // before the window
    ]);
    const days = await getStudentPracticeHistory('c1', now);
    expect(days.map((d) => d.minutes)).toEqual([0, 0, 0, 0, 5, 7, 0]);
  });

  it('adds up two sessions on the same day and lists each song once', async () => {
    result = ok([
      { created_at: '2026-03-28T08:00:00Z', duration_minutes: 10, songs: { title: 'Wonderwall' } },
      { created_at: '2026-03-28T18:00:00Z', duration_minutes: 15, songs: { title: 'Wonderwall' } },
    ]);
    const days = await getStudentPracticeHistory('c1', now);
    const day = days.find((d) => d.date === '2026-03-28');
    expect(day).toMatchObject({ minutes: 25, hasPractice: true, songs: ['Wonderwall'] });
  });

  it('gives the same result whatever order the sessions come in', async () => {
    const rows = [
      { created_at: '2026-03-27T08:00:00Z', duration_minutes: 5, songs: null },
      { created_at: '2026-03-28T08:00:00Z', duration_minutes: 7, songs: null },
    ];
    result = ok(rows);
    const forward = await getStudentPracticeHistory('c1', now);
    result = ok([...rows].reverse());
    const backward = await getStudentPracticeHistory('c1', now);
    expect(backward).toEqual(forward);
  });

  it.each([
    ['an array of songs', { songs: [{ title: 'Hey Joe' }] }, ['Hey Joe']],
    ['a single song object', { songs: { title: 'Hey Joe' } }, ['Hey Joe']],
    ['no song', { songs: null }, []],
    ['an empty song array', { songs: [] }, []],
  ])('reads the song from %s', async (_label, extra, expected) => {
    result = ok([{ created_at: '2026-03-28T08:00:00Z', duration_minutes: 5, ...extra }]);
    const days = await getStudentPracticeHistory('c1', now);
    expect(days.find((d) => d.date === '2026-03-28')?.songs).toEqual(expected);
  });

  it('counts a session with null minutes as zero and ignores one with no timestamp', async () => {
    result = ok([
      { created_at: '2026-03-28T08:00:00Z', duration_minutes: null, songs: null },
      { created_at: null, duration_minutes: 30, songs: null },
    ]);
    const days = await getStudentPracticeHistory('c1', now);
    expect(days.reduce((sum, d) => sum + d.minutes, 0)).toBe(0);
  });

  it('returns the seven empty days and logs only the message when the query fails', async () => {
    result = { data: null, error: { message: 'timeout' } };
    const days = await getStudentPracticeHistory('c1', now);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.minutes === 0)).toBe(true);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'timeout' });
  });

  it('treats null data without an error as no practice', async () => {
    result = ok(null);
    const days = await getStudentPracticeHistory('c1', now);
    expect(days.every((d) => d.minutes === 0)).toBe(true);
  });
});

describe('getStudentUpcomingLessons', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-25T00:30:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('returns [] for a child with no lessons', async () => {
    await expect(getStudentUpcomingLessons('c1')).resolves.toEqual([]);
  });

  it('defaults to three lessons and accepts another limit', async () => {
    await getStudentUpcomingLessons('c1');
    await getStudentUpcomingLessons('c1', 1);
    expect(callsOf('limit')).toEqual([[3], [1]]);
  });

  it('asks for this child only, not deleted, from now on, soonest first', async () => {
    await getStudentUpcomingLessons('child-4');
    expect(callsOf('eq')[0]).toEqual(['student_id', 'child-4']);
    expect(callsOf('is')[0]).toEqual(['deleted_at', null]);
    expect(callsOf('gte')[0]).toEqual(['scheduled_at', '2026-10-25T00:30:00.000Z']);
    expect(callsOf('order')[0]).toEqual(['scheduled_at', { ascending: true }]);
  });

  it.each([
    ['an array of teachers', [{ full_name: 'Piotr' }], 'Piotr'],
    ['a teacher object', { full_name: 'Piotr' }, 'Piotr'],
    ['no teacher', null, null],
    ['an empty teacher array', [], null],
    ['a teacher without a name', { full_name: null }, null],
  ])('reads the teacher from %s', async (_label, teacher, expected) => {
    result = ok([
      {
        id: 'l1',
        scheduled_at: '2026-10-26T15:00:00Z',
        title: 'Lekcja',
        teacher_id: 't1',
        teacher,
      },
    ]);
    const [lesson] = await getStudentUpcomingLessons('c1');
    expect(lesson.teacherName).toBe(expected);
  });

  it('maps a missing title and teacher id to null (a lesson with no teacher assigned)', async () => {
    result = ok([{ id: 'l1', scheduled_at: '2026-10-26T15:00:00Z', teacher: null }]);
    await expect(getStudentUpcomingLessons('c1')).resolves.toEqual([
      {
        id: 'l1',
        scheduledAt: '2026-10-26T15:00:00Z',
        title: null,
        teacherId: null,
        teacherName: null,
      },
    ]);
  });

  it('keeps the order of the rows it got (siblings with different teachers stay as they are)', async () => {
    result = ok([
      {
        id: 'a',
        scheduled_at: '2026-10-26T15:00:00Z',
        teacher_id: 't1',
        teacher: { full_name: 'A' },
      },
      {
        id: 'b',
        scheduled_at: '2026-10-27T15:00:00Z',
        teacher_id: 't2',
        teacher: { full_name: 'B' },
      },
    ]);
    const lessons = await getStudentUpcomingLessons('c1');
    expect(lessons.map((l) => [l.id, l.teacherName])).toEqual([
      ['a', 'A'],
      ['b', 'B'],
    ]);
  });

  it('returns [] and logs only the message when the query fails', async () => {
    result = { data: null, error: { message: 'denied' } };
    await expect(getStudentUpcomingLessons('c1')).resolves.toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'denied' });
  });

  it('returns [] for null data without an error', async () => {
    result = ok(null);
    await expect(getStudentUpcomingLessons('c1')).resolves.toEqual([]);
  });
});

describe('getStudentLatestNote', () => {
  const now = new Date('2026-12-31T23:30:00Z');

  it('returns null, without logging, when the child has no note', async () => {
    result = ok(null);
    await expect(getStudentLatestNote('c1', now)).resolves.toBeNull();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('returns null and logs only the message when the query fails', async () => {
    result = { data: null, error: { message: 'denied' } };
    await expect(getStudentLatestNote('c1', now)).resolves.toBeNull();
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'denied' });
  });

  it('returns null when an error comes together with a row', async () => {
    result = {
      data: { id: 'l1', notes: 'x', scheduled_at: '2026-12-01T10:00:00Z' },
      error: { message: 'partial' },
    };
    await expect(getStudentLatestNote('c1', now)).resolves.toBeNull();
  });

  it('only looks at past lessons with a non-empty note, newest first', async () => {
    await getStudentLatestNote('c1', now);
    expect(callsOf('lte')[0]).toEqual(['scheduled_at', '2026-12-31T23:30:00.000Z']);
    expect(callsOf('not')[0]).toEqual(['notes', 'is', null]);
    expect(callsOf('neq')[0]).toEqual(['notes', '']);
    expect(callsOf('order')[0]).toEqual(['scheduled_at', { ascending: false }]);
    expect(callsOf('limit')[0]).toEqual([1]);
  });

  it.each([
    ['an array', [{ full_name: 'Piotr' }], 'Piotr'],
    ['an object', { full_name: 'Piotr' }, 'Piotr'],
    ['null', null, null],
  ])('reads the teacher from %s', async (_label, teacher, expected) => {
    result = ok({
      id: 'l1',
      notes: 'Ćwicz akord F 🎸',
      scheduled_at: '2026-12-01T10:00:00Z',
      teacher_id: 't1',
      teacher,
    });
    await expect(getStudentLatestNote('c1', now)).resolves.toEqual({
      lessonId: 'l1',
      note: 'Ćwicz akord F 🎸',
      teacherId: 't1',
      teacherName: expected,
      lessonDate: '2026-12-01T10:00:00Z',
    });
  });

  it('gives a null teacher id when the lesson has no teacher', async () => {
    result = ok({ id: 'l1', notes: 'x', scheduled_at: '2026-12-01T10:00:00Z', teacher: null });
    expect(await getStudentLatestNote('c1', now)).toMatchObject({ teacherId: null });
  });
});
