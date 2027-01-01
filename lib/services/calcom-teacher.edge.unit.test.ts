import { resolveCalcomTeacherId } from './calcom-teacher';

const ID = '11111111-1111-4111-8111-111111111111';
const original = process.env.CALCOM_TEACHER_PROFILE_ID;

function adminWith(result: { data: unknown; error: unknown }) {
  const calls: Array<[string, unknown[]]> = [];
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'or', 'is']) {
    query[m] = (...args: unknown[]) => (calls.push([m, args]), query);
  }
  query.maybeSingle = async () => result;
  const from = (table: string) => (calls.push(['from', [table]]), query);
  return { admin: { from } as never, calls };
}

afterEach(() => {
  if (original === undefined) delete process.env.CALCOM_TEACHER_PROFILE_ID;
  else process.env.CALCOM_TEACHER_PROFILE_ID = original;
});

describe('resolveCalcomTeacherId: edges', () => {
  it.each([
    ['not set', undefined],
    ['empty', ''],
    ['only spaces', '   '],
    ['not a uuid', 'teacher'],
    ['a uuid with one group missing', '11111111-1111-4111-8111'],
  ])('refuses when the variable is %s, before any query', async (_label, value) => {
    if (value === undefined) delete process.env.CALCOM_TEACHER_PROFILE_ID;
    else process.env.CALCOM_TEACHER_PROFILE_ID = value;
    const { admin, calls } = adminWith({ data: { id: ID }, error: null });
    await expect(resolveCalcomTeacherId(admin)).rejects.toThrow(
      'CALCOM_TEACHER_PROFILE_ID is not set'
    );
    expect(calls).toEqual([]);
  });

  it('trims the variable and asks only for a teacher or admin profile with exactly that id', async () => {
    process.env.CALCOM_TEACHER_PROFILE_ID = `  ${ID.toUpperCase()}\n`;
    const { admin, calls } = adminWith({ data: { id: ID }, error: null });
    await expect(resolveCalcomTeacherId(admin)).resolves.toBe(ID.toUpperCase());
    expect(calls).toEqual(
      expect.arrayContaining([
        ['from', ['profiles']],
        ['eq', ['id', ID.toUpperCase()]],
        ['or', ['is_teacher.eq.true,is_admin.eq.true']],
        ['is', ['deleted_at', null]],
      ])
    );
  });

  it.each([
    ['a database error', { data: null, error: { message: 'rls' } }],
    ['no matching profile', { data: null, error: null }],
    ['an error next to a row', { data: { id: ID }, error: { message: 'partial' } }],
  ])('refuses on %s without repeating the profile id', async (_label, result) => {
    process.env.CALCOM_TEACHER_PROFILE_ID = ID;
    const { admin } = adminWith(result);
    const error = await resolveCalcomTeacherId(admin).catch((e: Error) => e);
    expect((error as Error).message).toBe(
      'Cal.com webhook: CALCOM_TEACHER_PROFILE_ID is not a teacher or admin'
    );
    expect((error as Error).message).not.toContain(ID);
  });
});
