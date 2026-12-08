import { ParentInviteSchema, StudentIdSchema } from '../ParentLinkSchema';

const UUID = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b';
const valid = { studentId: UUID, fullName: 'Anna Kowalska', email: 'anna@example.com' };

describe('ParentInviteSchema — studentId', () => {
  it.each([
    ['empty string', ''],
    ['whitespace', '   '],
    ['no hyphens', UUID.replace(/-/g, '')],
    ['braces', `{${UUID}}`],
    ['trailing space', `${UUID} `],
    ['one char short', UUID.slice(0, -1)],
    ['one char too long', `${UUID}0`],
    ['non-hex char', UUID.replace('3f2b', 'zzzz')],
    ['number', 12345],
    ['null', null],
    ['undefined', undefined],
    ['object', {}],
  ])('rejects %s', (_label, studentId) => {
    expect(ParentInviteSchema.safeParse({ ...valid, studentId }).success).toBe(false);
  });

  it('accepts an upper-case UUID', () => {
    expect(ParentInviteSchema.safeParse({ ...valid, studentId: UUID.toUpperCase() }).success).toBe(
      true
    );
  });

  it('rejects a PostgREST filter fragment in place of an id', () => {
    const result = ParentInviteSchema.safeParse({ ...valid, studentId: `${UUID},id.neq.x` });
    expect(result.success).toBe(false);
  });
});

describe('ParentInviteSchema — fullName', () => {
  const parse = (fullName: unknown) => ParentInviteSchema.safeParse({ ...valid, fullName });

  it.each([
    ['empty', ''],
    ['spaces only', '    '],
    ['tabs and newlines', '\t\n '],
    ['121 characters', 'a'.repeat(121)],
    ['10 000 characters', 'a'.repeat(10_000)],
    ['number', 42],
    ['null', null],
    ['undefined', undefined],
    ['array', ['Anna']],
  ])('rejects %s', (_label, fullName) => {
    expect(parse(fullName).success).toBe(false);
  });

  it.each([
    ['one character', 'A', 'A'],
    ['exactly 120 characters', 'a'.repeat(120), 'a'.repeat(120)],
    ['120 characters padded with spaces', `  ${'a'.repeat(120)}  `, 'a'.repeat(120)],
    ['Polish letters', 'Żaneta Ćwikła-Łoś', 'Żaneta Ćwikła-Łoś'],
    ['HTML characters (kept, escaped on output)', '<b>Anna</b> & "Co"', '<b>Anna</b> & "Co"'],
    ['PostgREST characters', 'a,b(c).d*e%f', 'a,b(c).d*e%f'],
  ])('accepts %s', (_label, input, expected) => {
    const result = parse(input);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.fullName).toBe(expected);
  });

  it('trims before counting length', () => {
    const result = parse(` ${'a'.repeat(120)} `);
    expect(result.success).toBe(true);
  });
});

describe('ParentInviteSchema — email', () => {
  const parse = (email: unknown) => ParentInviteSchema.safeParse({ ...valid, email });

  it.each([
    ['empty', ''],
    ['spaces only', '   '],
    ['no at sign', 'anna.example.com'],
    ['no domain', 'anna@'],
    ['no local part', '@example.com'],
    ['two at signs', 'a@b@example.com'],
    ['inner space', 'an na@example.com'],
    ['comma-separated list', 'a@example.com,b@example.com'],
    ['number', 5],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s', (_label, email) => {
    expect(parse(email).success).toBe(false);
  });

  it('lower-cases and trims, so the stored address matches the sign-up claim', () => {
    const result = parse('  Anna.Kowalska@Example.COM  ');
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe('anna.kowalska@example.com');
  });

  it('accepts a plus alias', () => {
    expect(parse('anna+dziecko@example.com').success).toBe(true);
  });

  it('rejects an address longer than 254 characters', () => {
    const tooLong = `${'a'.repeat(60)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.com`;
    expect(tooLong.length).toBeGreaterThan(254);
    expect(parse(tooLong).success).toBe(false);
  });
});

describe('ParentInviteSchema — shape', () => {
  it('reports every bad field at once', () => {
    const result = ParentInviteSchema.safeParse({ studentId: 'x', fullName: ' ', email: 'y' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path[0]);
      expect(paths).toEqual(expect.arrayContaining(['studentId', 'fullName', 'email']));
    }
  });

  it.each([[{}], [null], [undefined], ['text'], [[]]])('rejects the whole input %j', (input) => {
    expect(ParentInviteSchema.safeParse(input).success).toBe(false);
  });

  it('drops unknown keys, such as a parent id smuggled into the payload', () => {
    const result = ParentInviteSchema.safeParse({ ...valid, parentId: 'other', role: 'admin' });
    expect(result.success).toBe(true);
    if (result.success)
      expect(Object.keys(result.data).sort()).toEqual(['email', 'fullName', 'studentId']);
  });
});

describe('StudentIdSchema', () => {
  it('accepts a UUID and strips extra keys', () => {
    const result = StudentIdSchema.safeParse({ studentId: UUID, extra: 1 });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toEqual({ studentId: UUID });
  });

  it.each([
    [{}],
    [{ studentId: '' }],
    [{ studentId: 'not-a-uuid' }],
    [{ studentId: null }],
    [null],
  ])('rejects %j', (input) => {
    expect(StudentIdSchema.safeParse(input).success).toBe(false);
  });
});
