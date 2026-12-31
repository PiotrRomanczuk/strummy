import { extractIntakeAnswers, resolveStudentId } from './calcom-intake.helpers';
import { resolveChildProfile, resolveParentProfile } from './calcom-family';

const mockWarn = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    info: jest.fn(),
    warn: (...args: unknown[]) => mockWarn(...args),
    error: jest.fn(),
  }),
}));
jest.mock('./calcom-family', () => ({
  intakeNoteText: (age: number | null) => (age === null ? null : `age ${age}`),
  resolveParentProfile: jest.fn(),
  resolveChildProfile: jest.fn(),
}));

type Responses = NonNullable<Parameters<typeof extractIntakeAnswers>[0]>;
const answers = (record: Record<string, unknown>): Responses =>
  Object.fromEntries(Object.entries(record).map(([k, value]) => [k, { value }]));

describe('extractIntakeAnswers: edges', () => {
  it.each([
    ['undefined', undefined],
    ['an empty object', {}],
    ['answers with no value', { student_age: {}, has_own_instrument: {} } as unknown as Responses],
  ])('gives all-empty answers for %s', (_label, responses) => {
    expect(extractIntakeAnswers(responses)).toEqual({
      isForChild: false,
      childName: null,
      age: null,
      hasOwnInstrument: null,
      skillLevel: null,
    });
  });

  it.each([
    ['a number', 12, 12],
    ['a number as text', '12', 12],
    ['text with spaces', ' 12 ', 12],
    ['a decimal as text', '12.5', 12.5],
    ['words', 'dwanaście', null],
    ['an empty string', '', null],
    ['null', null, null],
    ['an object', {}, null],
    ['zero as text', '0', null],
  ])('reads an age given as %s', (_label, raw, expected) => {
    expect(extractIntakeAnswers(answers({ student_age: raw })).age).toBe(expected);
  });

  it.each([
    ['Tak', true],
    ['Nie', false],
    ['tak', null],
    [' Tak ', null],
    [true, null],
    ['', null],
  ])('reads the instrument answer %j as %s', (raw, expected) => {
    expect(extractIntakeAnswers(answers({ has_own_instrument: raw })).hasOwnInstrument).toBe(
      expected
    );
  });

  it.each([
    ['Zaczynam od zera', 'beginner'],
    ['Podstawowy', 'novice'],
    ['Średniozaawansowany', 'intermediate'],
    ['Zaawansowany', 'advanced'],
    ['średniozaawansowany', null],
    ['Expert', null],
    [3, null],
  ])('maps the skill answer %j to %s', (raw, expected) => {
    expect(extractIntakeAnswers(answers({ guitar_skill_level: raw })).skillLevel).toBe(expected);
  });

  it.each([
    ['whitespace only', '   ', null],
    ['not text', 42, null],
    ['padded text', '  Zosia 🎸  ', 'Zosia 🎸'],
    ['10 000 characters', 'Z'.repeat(10_000), 'Z'.repeat(120)],
  ])('reads the child name when it is %s', (_label, raw, expected) => {
    expect(extractIntakeAnswers(answers({ child_name: raw })).childName).toBe(expected);
  });

  it.each([
    ['Swoje dziecko', true],
    ['Siebie', false],
    ['swoje dziecko', false],
  ])('answer %j means isForChild %s', (raw, expected) => {
    expect(extractIntakeAnswers(answers({ student_or_child: raw })).isForChild).toBe(expected);
  });
});

describe('resolveStudentId: edges', () => {
  const intake = {
    isForChild: false,
    childName: null,
    age: null,
    hasOwnInstrument: null,
    skillLevel: null,
  };
  const attendee = { name: 'Ada', email: 'x', phoneNumber: '+48 600 000 000' };

  function adminWith(opts: {
    found?: unknown;
    lookupError?: string;
    insert?: { data: unknown; error: unknown };
  }) {
    const insert = jest.fn();
    const eq = jest.fn();
    const query: Record<string, unknown> = {};
    for (const m of ['select', 'limit']) query[m] = () => query;
    query.eq = (...args: unknown[]) => (eq(...args), query);
    query.insert = (row: unknown) => (insert(row), query);
    query.maybeSingle = async () =>
      opts.lookupError
        ? { data: null, error: { message: opts.lookupError } }
        : { data: opts.found ?? null, error: null };
    query.single = async () => opts.insert ?? { data: { id: 'created' }, error: null };
    return { admin: { from: () => query } as never, insert, eq };
  }

  beforeEach(() => jest.clearAllMocks());

  it('returns a known profile and writes nothing, whatever the form says about skill', async () => {
    const { admin, insert } = adminWith({
      found: { id: 'known', is_student: true, is_parent: false },
    });
    const id = await resolveStudentId(admin, attendee, 'ada@example.com', {
      ...intake,
      skillLevel: 'advanced',
    });
    expect(id).toBe('known');
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([
    ['a parent', { is_student: false, is_parent: true }],
    ['neither a student nor a parent', { is_student: false, is_parent: false }],
    ['a profile without role flags', { is_student: null, is_parent: null }],
  ])('refuses %s, writes nothing and logs no address', async (_label, flags) => {
    const { admin, insert } = adminWith({ found: { id: 'known', ...flags } });
    await expect(resolveStudentId(admin, attendee, 'ada@example.com', intake)).resolves.toBeNull();
    expect(insert).not.toHaveBeenCalled();
    expect(mockWarn.mock.calls).toEqual([[expect.any(String), { profileId: 'known' }]]);
    expect(JSON.stringify(mockWarn.mock.calls)).not.toContain('ada@');
  });

  it('looks an address with filter characters up as a plain value, not as filter syntax', async () => {
    const { admin, eq } = adminWith({});
    await resolveStudentId(admin, attendee, 'a,b)@example.com', intake);
    expect(eq).toHaveBeenCalledWith('email', 'a,b)@example.com');
  });

  it('stores the new shadow student under the trimmed lower-case address', async () => {
    const { admin, insert } = adminWith({});
    await resolveStudentId(admin, attendee, '  ADA@Example.COM ', intake);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        invite_email: 'ada@example.com',
        is_shadow: true,
        is_student: true,
      })
    );
  });

  it('throws on a failed profile lookup instead of creating a possible duplicate', async () => {
    const { admin, insert } = adminWith({ lookupError: 'timeout' });
    await expect(resolveStudentId(admin, attendee, 'ada@example.com', intake)).rejects.toThrow(
      'timeout'
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([
    ['an insert error', { data: null, error: { message: 'dup' } }],
    ['no row and no error', { data: null, error: null }],
  ])('throws a message with no address on %s', async (_label, insertResult) => {
    const { admin } = adminWith({ insert: insertResult });
    const error = await resolveStudentId(admin, attendee, 'ada@example.com', intake).catch(
      (e: Error) => e
    );
    expect((error as Error).message).toBe('Cal.com webhook: could not create student profile');
  });

  it('for a child booking asks the family module for the parent first, then the child', async () => {
    (resolveParentProfile as jest.Mock).mockResolvedValue('parent-1');
    (resolveChildProfile as jest.Mock).mockResolvedValue('child-1');
    const { admin, insert } = adminWith({});
    const id = await resolveStudentId(admin, attendee, 'mum@example.com', {
      ...intake,
      isForChild: true,
    });
    expect(id).toBe('child-1');
    expect(resolveParentProfile).toHaveBeenCalledWith(
      admin,
      'mum@example.com',
      'Ada',
      '+48 600 000 000'
    );
    expect(insert).not.toHaveBeenCalled();
  });
});
