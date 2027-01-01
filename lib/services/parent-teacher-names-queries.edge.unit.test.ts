import { withChildTeacherNames } from './parent-teacher-names-queries';

const mockWarn = jest.fn();

jest.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => mockWarn(...a), error: jest.fn(), info: jest.fn() },
}));

let rpcResult: { data: unknown; error: { message: string } | null };
let rpcCalls: Array<[string, unknown]>;

jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push([name, args]);
      return rpcResult;
    },
  }),
}));

type Row = { id: string; teacherId: string | null; teacherName: string | null };
const lesson = (id: string, teacherId: string | null, teacherName: string | null = null): Row => ({
  id,
  teacherId,
  teacherName,
});
const names = (...pairs: Array<[string, string | null]>) => ({
  data: pairs.map(([id, full_name]) => ({ id, full_name })),
  error: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  rpcCalls = [];
  rpcResult = names();
});

describe('withChildTeacherNames — when no lookup is needed', () => {
  it('returns empty input untouched without calling the database', async () => {
    await expect(withChildTeacherNames('c1', [], null)).resolves.toEqual({
      lessons: [],
      note: null,
    });
    expect(rpcCalls).toEqual([]);
  });

  it('does not call the database when every teacher name is already there', async () => {
    const lessons = [lesson('l1', 't1', 'Piotr')];
    await withChildTeacherNames('c1', lessons, lesson('n1', 't1', 'Piotr'));
    expect(rpcCalls).toEqual([]);
  });

  it('does not call the database for a lesson with no teacher at all', async () => {
    await withChildTeacherNames('c1', [lesson('l1', null, null)], null);
    expect(rpcCalls).toEqual([]);
  });
});

describe('withChildTeacherNames — filling names', () => {
  it('asks once, for this child, however many rows lack a name', async () => {
    rpcResult = names(['t1', 'Piotr']);
    await withChildTeacherNames(
      'child-3',
      [lesson('a', 't1'), lesson('b', 't1')],
      lesson('n', 't1')
    );
    expect(rpcCalls).toEqual([['child_teacher_names', { p_child_id: 'child-3' }]]);
  });

  it("gives siblings' lessons the right teacher each (different teachers)", async () => {
    rpcResult = names(['t1', 'Piotr'], ['t2', 'Marta']);
    const { lessons } = await withChildTeacherNames(
      'c1',
      [lesson('a', 't1'), lesson('b', 't2')],
      null
    );
    expect(lessons.map((l) => l.teacherName)).toEqual(['Piotr', 'Marta']);
  });

  it('fills the note as well as the lessons', async () => {
    rpcResult = names(['t1', 'Żaneta Łoś']);
    const { lessons, note } = await withChildTeacherNames('c1', [], lesson('n', 't1'));
    expect(lessons).toEqual([]);
    expect(note?.teacherName).toBe('Żaneta Łoś');
  });

  it('keeps a name that is already there even when the lookup says something else', async () => {
    rpcResult = names(['t1', 'Other Name']);
    const { lessons } = await withChildTeacherNames(
      'c1',
      [lesson('a', 't1', 'Piotr'), lesson('b', 't1')],
      null
    );
    expect(lessons.map((l) => l.teacherName)).toEqual(['Piotr', 'Other Name']);
  });

  it.each(['', '   '])('treats a teacher name of %p as missing', async (blank) => {
    rpcResult = names(['t1', 'Piotr'], ['t2', blank]);
    const { lessons } = await withChildTeacherNames(
      'c1',
      [lesson('a', 't1', blank), lesson('b', 't2', blank), lesson('c', null, blank)],
      null
    );
    expect(lessons.map((l) => l.teacherName)).toEqual(['Piotr', null, null]);
  });

  it('leaves a teacher the parent may not see with a null name', async () => {
    rpcResult = names(['t1', 'Piotr']);
    const { lessons } = await withChildTeacherNames('c1', [lesson('a', 't9')], null);
    expect(lessons[0].teacherName).toBeNull();
  });

  it('leaves a lesson without a teacher id untouched while another is filled', async () => {
    rpcResult = names(['t1', 'Piotr']);
    const { lessons } = await withChildTeacherNames(
      'c1',
      [lesson('a', null), lesson('b', 't1')],
      null
    );
    expect(lessons.map((l) => l.teacherName)).toEqual([null, 'Piotr']);
  });

  it('keeps the order of the lessons and every other field', async () => {
    rpcResult = names(['t1', 'Piotr']);
    const { lessons } = await withChildTeacherNames(
      'c1',
      [
        { ...lesson('z', 't1'), title: 'Last' },
        { ...lesson('a', 't1'), title: 'First' },
      ],
      null
    );
    expect(lessons.map((l) => [l.id, (l as Row & { title: string }).title])).toEqual([
      ['z', 'Last'],
      ['a', 'First'],
    ]);
  });

  it('handles a duplicate teacher row from the database', async () => {
    rpcResult = names(['t1', 'Piotr'], ['t1', 'Piotr']);
    const { lessons } = await withChildTeacherNames('c1', [lesson('a', 't1')], null);
    expect(lessons[0].teacherName).toBe('Piotr');
  });

  it('keeps a null teacher name from the database as null', async () => {
    rpcResult = names(['t1', null]);
    const { lessons } = await withChildTeacherNames('c1', [lesson('a', 't1')], null);
    expect(lessons[0].teacherName).toBeNull();
  });

  it('does not change the rows it was given', async () => {
    rpcResult = names(['t1', 'Piotr']);
    const input = [lesson('a', 't1')];
    const note = lesson('n', 't1');
    await withChildTeacherNames('c1', input, note);
    expect(input[0].teacherName).toBeNull();
    expect(note.teacherName).toBeNull();
  });
});

describe('withChildTeacherNames — dependency failures', () => {
  it('leaves names empty and logs only the message when the lookup fails', async () => {
    rpcResult = { data: null, error: { message: 'not your child' } };
    const { lessons, note } = await withChildTeacherNames(
      'c1',
      [lesson('a', 't1')],
      lesson('n', 't1')
    );
    expect(lessons[0].teacherName).toBeNull();
    expect(note?.teacherName).toBeNull();
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'not your child' });
  });

  it('leaves names empty when the lookup returns null data without an error', async () => {
    rpcResult = { data: null, error: null };
    const { lessons } = await withChildTeacherNames('c1', [lesson('a', 't1')], null);
    expect(lessons[0].teacherName).toBeNull();
  });

  it('leaves names empty for a child of another family (the function returns no rows)', async () => {
    rpcResult = names();
    const { lessons } = await withChildTeacherNames('foreign-child', [lesson('a', 't1')], null);
    expect(lessons[0].teacherName).toBeNull();
  });
});
