import {
  MATCH_WINDOW_MS,
  createLesson,
  durationMinutes,
  fail,
  findNearbyLesson,
  findStudent,
  lessonIsOwnedBy,
  ownerFilter,
  type IngestTranscriptInput,
} from './lesson-transcript-matching';
import { createLogger } from '@/lib/logger';

jest.mock('@/lib/logger', () => {
  const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { createLogger: () => log };
});

type Result = { data: unknown; error: { message: string } | null };

/** One chainable query; every call is recorded, awaiting or `maybeSingle`/`single` gives `result`. */
function fakeAdmin(results: Result[]) {
  const calls: Array<[string, unknown[]]> = [];
  const from = jest.fn(() => {
    const result = results.shift() ?? { data: [], error: null };
    const query: Record<string, unknown> = {};
    for (const m of ['select', 'ilike', 'limit', 'eq', 'is', 'neq', 'gte', 'lte', 'insert']) {
      query[m] = (...args: unknown[]) => (calls.push([m, args]), query);
    }
    query.maybeSingle = async () => result;
    query.single = async () => result;
    query.then = (resolve: (r: Result) => void) => resolve(result);
    return query;
  });
  return { admin: { from } as never, calls };
}

const input = (over: Partial<IngestTranscriptInput> = {}) =>
  ({
    started_at: '2026-12-10T16:00:00Z',
    teacherProfileId: 'teacher-1',
    ...over,
  }) as IngestTranscriptInput;

beforeEach(() => jest.clearAllMocks());

describe('durationMinutes: edges', () => {
  it.each([
    ['no end', '2026-12-10T16:00:00Z', undefined, 60],
    ['end equals start', '2026-12-10T16:00:00Z', '2026-12-10T16:00:00Z', 60],
    ['end before start', '2026-12-10T17:00:00Z', '2026-12-10T16:00:00Z', 60],
    ['an unreadable end', '2026-12-10T16:00:00Z', 'later', 60],
    ['an unreadable start', 'earlier', '2026-12-10T16:00:00Z', 60],
    ['29 seconds', '2026-12-10T16:00:00Z', '2026-12-10T16:00:29Z', 15],
    ['14 minutes', '2026-12-10T16:00:00Z', '2026-12-10T16:14:00Z', 15],
    ['15 minutes', '2026-12-10T16:00:00Z', '2026-12-10T16:15:00Z', 15],
    ['45 minutes', '2026-12-10T16:00:00Z', '2026-12-10T16:45:00Z', 45],
    ['180 minutes', '2026-12-10T16:00:00Z', '2026-12-10T19:00:00Z', 180],
    ['181 minutes', '2026-12-10T16:00:00Z', '2026-12-10T19:01:00Z', 180],
    ['4 hours', '2026-12-10T16:00:00Z', '2026-12-10T20:00:00Z', 180],
    ['over midnight in Warsaw', '2026-12-10T23:30:00+01:00', '2026-12-11T00:30:00+01:00', 60],
    ['the Warsaw spring DST gap', '2026-03-29T01:30:00+01:00', '2026-03-29T03:30:00+02:00', 60],
    ['a leap day', '2028-02-29T23:00:00Z', '2028-03-01T00:30:00Z', 90],
  ])('for %s', (_label, start, end, expected) => {
    expect(durationMinutes(start, end)).toBe(expected);
  });
});

describe('ownerFilter and lessonIsOwnedBy: edges', () => {
  it('gives no filter to an admin, and the profile id to everyone else', () => {
    expect(ownerFilter(input({ isAdmin: true }))).toBeNull();
    expect(ownerFilter(input({ isAdmin: false }))).toBe('teacher-1');
    expect(ownerFilter(input())).toBe('teacher-1');
  });

  it('needs no query for an admin', async () => {
    const { admin, calls } = fakeAdmin([]);
    await expect(lessonIsOwnedBy(admin, 'l1', null)).resolves.toBe(true);
    expect(calls).toEqual([]);
  });

  it.each([
    ['the lesson belongs to this teacher', { data: { teacher_id: 't1' }, error: null }, true],
    ['the lesson belongs to another teacher', { data: { teacher_id: 't2' }, error: null }, false],
    ['the lesson does not exist', { data: null, error: null }, false],
    ['the lesson has no teacher', { data: { teacher_id: null }, error: null }, false],
  ])('for a non-admin: %s', async (_label, result, expected) => {
    const { admin } = fakeAdmin([result]);
    await expect(lessonIsOwnedBy(admin, 'l1', 't1')).resolves.toBe(expected);
  });

  it('throws a fixed message when the owner lookup fails', async () => {
    const { admin } = fakeAdmin([
      { data: null, error: { message: 'details with ada@example.com' } },
    ]);
    await expect(lessonIsOwnedBy(admin, 'l1', 't1')).rejects.toThrow(
      'lesson-transcripts: lesson owner lookup failed'
    );
  });
});

describe('findStudent: edges', () => {
  const row = (over: Record<string, unknown>) => ({
    id: 's1',
    full_name: 'Ada',
    email: null,
    invite_email: null,
    ...over,
  });

  it('looks the trimmed lower-case address up in both columns', async () => {
    const { admin, calls } = fakeAdmin([
      { data: [], error: null },
      { data: [], error: null },
    ]);
    await findStudent(admin, '  ADA@Example.com ');
    expect(calls.filter(([m]) => m === 'ilike')).toEqual([
      ['ilike', ['email', 'ada@example.com']],
      ['ilike', ['invite_email', 'ada@example.com']],
    ]);
  });

  it('refuses a row the wildcard matched but the exact comparison does not ("_" is a wildcard)', async () => {
    const { admin } = fakeAdmin([
      { data: [row({ email: 'axb@example.com' })], error: null },
      { data: [], error: null },
    ]);
    await expect(findStudent(admin, 'a_b@example.com')).resolves.toBeNull();
  });

  it('finds a student by invite_email in another letter case', async () => {
    const { admin } = fakeAdmin([
      { data: null, error: null },
      { data: [row({ invite_email: 'ADA@EXAMPLE.COM' })], error: null },
    ]);
    await expect(findStudent(admin, 'ada@example.com')).resolves.toEqual({ id: 's1', name: 'Ada' });
  });

  it.each([
    ['empty', ''],
    ['spaces', '   '],
    ['a lone percent sign', '%'],
  ])('finds nobody for an address that is %s', async (_label, address) => {
    const { admin } = fakeAdmin([
      { data: [row({ email: 'ada@example.com' })], error: null },
      { data: [row({ invite_email: 'bob@example.com' })], error: null },
    ]);
    await expect(findStudent(admin, address)).resolves.toBeNull();
  });

  it('throws a fixed message, without the address, when either lookup fails', async () => {
    const { admin } = fakeAdmin([
      { data: [], error: null },
      { data: null, error: { message: 'x ada@example.com' } },
    ]);
    const error = await findStudent(admin, 'ada@example.com').catch((e: Error) => e);
    expect((error as Error).message).toBe('lesson-transcripts: student lookup failed');
  });
});

describe('findNearbyLesson: edges', () => {
  const START = '2026-12-10T16:00:00Z';
  const at = (minutes: number) =>
    new Date(new Date(START).getTime() + minutes * 60_000).toISOString();

  it('asks for exactly 90 minutes either side, both ends included, never a cancelled lesson', async () => {
    const { admin, calls } = fakeAdmin([{ data: [], error: null }]);
    await findNearbyLesson(admin, 's1', START, null);
    expect(MATCH_WINDOW_MS).toBe(90 * 60_000);
    expect(calls).toEqual(
      expect.arrayContaining([
        ['gte', ['scheduled_at', at(-90)]],
        ['lte', ['scheduled_at', at(90)]],
        ['neq', ['status', 'CANCELLED']],
      ])
    );
  });

  it('limits to one teacher only when a teacher id is given', async () => {
    const withTeacher = fakeAdmin([{ data: [], error: null }]);
    await findNearbyLesson(withTeacher.admin, 's1', START, 't1');
    expect(withTeacher.calls).toContainEqual(['eq', ['teacher_id', 't1']]);
    const admin = fakeAdmin([{ data: [], error: null }]);
    await findNearbyLesson(admin.admin, 's1', START, null);
    expect(admin.calls.some(([m, args]) => m === 'eq' && args[0] === 'teacher_id')).toBe(false);
  });

  it('picks the closest lesson, and the first listed when two are equally close', async () => {
    const { admin } = fakeAdmin([
      {
        data: [
          { id: 'far', scheduled_at: at(60) },
          { id: 'early', scheduled_at: at(-20) },
          { id: 'late', scheduled_at: at(20) },
        ],
        error: null,
      },
    ]);
    await expect(findNearbyLesson(admin, 's1', START, null)).resolves.toBe('early');
  });

  it.each([
    ['an empty list', { data: [], error: null }],
    ['null data', { data: null, error: null }],
  ])('answers null for %s', async (_label, result) => {
    const { admin } = fakeAdmin([result]);
    await expect(findNearbyLesson(admin, 's1', START, null)).resolves.toBeNull();
  });

  it('throws a fixed message when the lookup fails, and rejects an unreadable start', async () => {
    const failing = fakeAdmin([{ data: null, error: { message: 'x' } }]);
    await expect(findNearbyLesson(failing.admin, 's1', START, null)).rejects.toThrow(
      'lesson lookup failed'
    );
    const { admin } = fakeAdmin([{ data: [], error: null }]);
    await expect(findNearbyLesson(admin, 's1', 'not a date', null)).rejects.toThrow(RangeError);
  });
});

describe('createLesson and fail: edges', () => {
  it.each([
    ['no title', undefined, 'Lekcja 2026-12-10'],
    ['a null title', null, 'Lekcja 2026-12-10'],
    ['a title with Polish letters and emoji', 'Zażółć 🎸', 'Zażółć 🎸'],
  ])(
    'creates a recording lesson waiting for confirmation, titled from %s',
    async (_label, title, expected) => {
      const { admin, calls } = fakeAdmin([{ data: { id: 'new' }, error: null }]);
      await expect(
        createLesson(admin, input({ title } as Partial<IngestTranscriptInput>), 's1')
      ).resolves.toBe('new');
      expect(calls).toContainEqual([
        'insert',
        [
          expect.objectContaining({
            title: expected,
            status: 'SCHEDULED',
            student_id: 's1',
            teacher_id: 'teacher-1',
          }),
        ],
      ]);
    }
  );

  it.each([
    ['an insert error', { data: null, error: { message: 'check constraint' } }],
    ['no row and no error', { data: null, error: null }],
  ])('throws a fixed message on %s', async (_label, result) => {
    const { admin } = fakeAdmin([result]);
    await expect(createLesson(admin, input(), 's1')).rejects.toThrow(
      'lesson-transcripts: lesson create failed'
    );
  });

  it('fail logs the step and database message but throws only the step', () => {
    expect(() => fail('demo step', 'db said no')).toThrow('lesson-transcripts: demo step failed');
    const log = createLogger('x') as unknown as { error: jest.Mock };
    expect(log.error).toHaveBeenCalledWith('[lesson-transcripts] demo step failed', {
      error: 'db said no',
    });
  });
});
