import { getChildAssignments, getChildPastLessons } from './parent-child-activity-queries';

const mockWarn = jest.fn();

jest.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => mockWarn(...a), error: jest.fn(), info: jest.fn() },
}));

type Result = { data: unknown; error: { message: string } | null };
type Call = { method: string; args: unknown[] };

let openResult: Result;
let doneResult: Result;
let lessonsResult: Result;
let calls: Record<'open' | 'done' | 'lessons', Call[]>;

/** A chain that records every call and resolves like a PostgREST builder when awaited. */
function recordingChain(table: string) {
  const own: Call[] = [];
  let isOpen = false;
  const chain: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown) => {
      const key = table === 'lessons' ? 'lessons' : isOpen ? 'open' : 'done';
      calls[key] = own;
      return resolve(key === 'lessons' ? lessonsResult : key === 'open' ? openResult : doneResult);
    },
  };
  for (const method of ['select', 'eq', 'is', 'in', 'lt', 'order', 'limit']) {
    chain[method] = (...args: unknown[]) => {
      own.push({ method, args });
      if (method === 'in') isOpen = true;
      return chain;
    };
  }
  return chain;
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: (table: string) => recordingChain(table) }),
}));

const ok = (rows: unknown[]): Result => ({ data: rows, error: null });
const row = (overrides: Record<string, unknown>) => ({
  id: 'a1',
  title: 'Gamma C',
  status: 'not_started',
  due_date: '2026-12-10',
  ...overrides,
});
const findCall = (list: Call[], method: string) => list.filter((c) => c.method === method);

beforeEach(() => {
  jest.clearAllMocks();
  openResult = ok([]);
  doneResult = ok([]);
  lessonsResult = ok([]);
  calls = { open: [], done: [], lessons: [] };
});

describe('getChildAssignments — overdue is judged on the Warsaw calendar day', () => {
  const statusAt = async (now: string, dueDate: string | null, status = 'not_started') => {
    openResult = ok([row({ status, due_date: dueDate })]);
    const [assignment] = await getChildAssignments('c1', new Date(now));
    return assignment.status;
  };

  it('is not overdue on the due day itself', async () => {
    expect(await statusAt('2026-12-10T09:00:00Z', '2026-12-10')).toBe('not_started');
  });

  it('is overdue the day after the due date', async () => {
    expect(await statusAt('2026-12-11T09:00:00Z', '2026-12-10')).toBe('overdue');
  });

  it('is overdue just after Warsaw midnight although UTC is still the due day', async () => {
    // 23:30 UTC on 28 Mar is 00:30 on 29 Mar in Warsaw (the day clocks go forward).
    expect(await statusAt('2026-03-28T23:30:00Z', '2026-03-28')).toBe('overdue');
  });

  it('is still on time at 23:59 Warsaw time on the due day', async () => {
    // 22:59 UTC on 24 Oct = 00:59 on 25 Oct CEST; 23:59 CET on 25 Oct = 22:59 UTC.
    expect(await statusAt('2026-10-25T22:59:00Z', '2026-10-25')).toBe('not_started');
  });

  it('turns overdue at Warsaw midnight on the day clocks go back', async () => {
    expect(await statusAt('2026-10-25T23:00:00Z', '2026-10-25')).toBe('overdue');
  });

  it('rolls over the year end in Warsaw time', async () => {
    expect(await statusAt('2026-12-31T23:00:00Z', '2026-12-31')).toBe('overdue');
    expect(await statusAt('2026-12-31T22:59:00Z', '2026-12-31')).toBe('not_started');
  });

  it('knows 29 February 2028 exists', async () => {
    expect(await statusAt('2028-02-28T23:00:00Z', '2028-02-28')).toBe('overdue');
    expect(await statusAt('2028-02-28T22:59:00Z', '2028-02-29')).toBe('not_started');
  });

  it('marks an in-progress task overdue too', async () => {
    expect(await statusAt('2026-12-20T09:00:00Z', '2026-12-10', 'in_progress')).toBe('overdue');
  });

  it.each(['completed', 'cancelled', 'overdue'])('leaves a %s task as it is', async (status) => {
    expect(await statusAt('2026-12-20T09:00:00Z', '2026-12-10', status)).toBe(status);
  });

  it('never marks a task without a due date overdue', async () => {
    expect(await statusAt('2030-01-01T00:00:00Z', null)).toBe('not_started');
  });

  it('compares only the date part of a due date given as a timestamp', async () => {
    expect(await statusAt('2026-12-10T09:00:00Z', '2026-12-10T23:59:00+00:00')).toBe('not_started');
  });
});

describe('getChildAssignments — rows and limits', () => {
  it('returns an empty list for a child with no homework', async () => {
    await expect(getChildAssignments('c1', new Date())).resolves.toEqual([]);
  });

  it('puts open homework before finished homework', async () => {
    openResult = ok([row({ id: 'open' })]);
    doneResult = ok([row({ id: 'done', status: 'completed' })]);
    const items = await getChildAssignments('c1', new Date('2026-12-01T09:00:00Z'));
    expect(items.map((i) => i.id)).toEqual(['open', 'done']);
  });

  it('shows at most 8 items and keeps the open ones when both groups are full', async () => {
    openResult = ok(Array.from({ length: 8 }, (_, i) => row({ id: `o${i}` })));
    doneResult = ok(Array.from({ length: 8 }, (_, i) => row({ id: `d${i}`, status: 'completed' })));
    const items = await getChildAssignments('c1', new Date('2026-12-01T09:00:00Z'));
    expect(items).toHaveLength(8);
    expect(items.every((i) => i.id.startsWith('o'))).toBe(true);
  });

  it('maps missing title and due date to null', async () => {
    openResult = ok([{ id: 'x', status: 'not_started' }]);
    const [item] = await getChildAssignments('c1', new Date());
    expect(item).toEqual({ id: 'x', title: null, status: 'not_started', dueDate: null });
  });

  it('asks for this child only, skips deleted rows and orders each group correctly', async () => {
    await getChildAssignments('child-9', new Date());
    expect(findCall(calls.open, 'eq')[0].args).toEqual(['student_id', 'child-9']);
    expect(findCall(calls.open, 'is')[0].args).toEqual(['deleted_at', null]);
    expect(findCall(calls.open, 'in')[0].args[1]).toEqual([
      'not_started',
      'in_progress',
      'overdue',
    ]);
    expect(findCall(calls.open, 'order')[0].args[1]).toEqual({
      ascending: true,
      nullsFirst: false,
    });
    expect(findCall(calls.done, 'eq').map((c) => c.args)).toContainEqual(['status', 'completed']);
    expect(findCall(calls.done, 'order')[0].args[1]).toEqual({
      ascending: false,
      nullsFirst: false,
    });
    expect(findCall(calls.open, 'limit')[0].args).toEqual([8]);
  });

  it('passes a child id full of filter characters as one plain value', async () => {
    const nasty = 'x,deleted_at.is.null)(*%';
    await getChildAssignments(nasty, new Date());
    expect(findCall(calls.open, 'eq')[0].args).toEqual(['student_id', nasty]);
  });
});

describe('getChildAssignments — dependency failures', () => {
  it.each([
    ['the open query', 'open'],
    ['the finished query', 'done'],
  ])('returns [] and logs only the message when %s fails', async (_label, which) => {
    const failure: Result = { data: null, error: { message: 'permission denied' } };
    openResult = which === 'open' ? failure : ok([row({ id: 'fine' })]);
    doneResult = which === 'done' ? failure : ok([row({ id: 'fine', status: 'completed' })]);
    await expect(getChildAssignments('c1', new Date())).resolves.toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'permission denied' });
  });

  it('returns [] when both queries answer with null data and no error', async () => {
    openResult = { data: null, error: null };
    doneResult = { data: null, error: null };
    await expect(getChildAssignments('c1', new Date())).resolves.toEqual([]);
  });
});

describe('getChildPastLessons', () => {
  const now = new Date('2026-12-06T10:00:00Z');

  it('returns [] for a child with no lessons', async () => {
    await expect(getChildPastLessons('c1', now)).resolves.toEqual([]);
  });

  it('maps rows and turns a missing title into null', async () => {
    lessonsResult = ok([
      { id: 'l1', scheduled_at: '2026-12-01T15:00:00Z', title: null, status: 'completed' },
      { id: 'l2', scheduled_at: '2026-11-24T15:00:00Z', status: 'cancelled' },
    ]);
    await expect(getChildPastLessons('c1', now)).resolves.toEqual([
      { id: 'l1', scheduledAt: '2026-12-01T15:00:00Z', title: null, status: 'completed' },
      { id: 'l2', scheduledAt: '2026-11-24T15:00:00Z', title: null, status: 'cancelled' },
    ]);
  });

  it('asks only for this child, not deleted, before now, newest first, at most 5', async () => {
    await getChildPastLessons('child-7', now);
    expect(findCall(calls.lessons, 'eq')[0].args).toEqual(['student_id', 'child-7']);
    expect(findCall(calls.lessons, 'is')[0].args).toEqual(['deleted_at', null]);
    expect(findCall(calls.lessons, 'lt')[0].args).toEqual(['scheduled_at', now.toISOString()]);
    expect(findCall(calls.lessons, 'order')[0].args).toEqual([
      'scheduled_at',
      { ascending: false },
    ]);
    expect(findCall(calls.lessons, 'limit')[0].args).toEqual([5]);
  });

  it('keeps an exact-now boundary out of the "past" filter by using a strict less-than', async () => {
    await getChildPastLessons('c1', new Date('2026-03-29T01:00:00.000Z'));
    expect(findCall(calls.lessons, 'lt')[0].args[1]).toBe('2026-03-29T01:00:00.000Z');
  });

  it('returns [] and logs only the message when the query fails', async () => {
    lessonsResult = { data: null, error: { message: 'boom' } };
    await expect(getChildPastLessons('c1', now)).resolves.toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'boom' });
  });

  it('returns [] when the answer has neither data nor an error', async () => {
    lessonsResult = { data: null, error: null };
    await expect(getChildPastLessons('c1', now)).resolves.toEqual([]);
  });
});
