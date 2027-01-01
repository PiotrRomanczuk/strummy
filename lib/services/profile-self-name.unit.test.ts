import { resolveFullName } from './profile-self-name';

type Client = Parameters<typeof resolveFullName>[0];

/** A hand-built client answering the one read of the stored name halves. */
const storedName = (result: { data: unknown; error: unknown }) => {
  const reads: unknown[][] = [];
  const query = {
    select: (...args: unknown[]) => (reads.push(['select', ...args]), query),
    eq: (...args: unknown[]) => (reads.push(['eq', ...args]), query),
    single: async () => result,
  };
  const client = { from: (table: string) => (reads.push(['from', table]), query) };
  return { client: client as unknown as Client, reads };
};
const noRead = storedName({ data: null, error: new Error('must not be read') }).client;

describe('resolveFullName', () => {
  it('keeps an explicit full_name as sent, without reading the row', async () => {
    expect(await resolveFullName(noRead, 'u', { full_name: 'Dr Ada', first_name: 'Ada' })).toEqual({
      fullName: 'Dr Ada',
    });
  });

  it('leaves the name alone when no name field is sent', async () => {
    expect(await resolveFullName(noRead, 'u', {})).toEqual({ fullName: undefined });
  });

  it('joins both halves without reading the row', async () => {
    expect(
      await resolveFullName(noRead, 'u', { first_name: 'Ada', last_name: 'Lovelace' })
    ).toEqual({ fullName: 'Ada Lovelace' });
  });

  it('reads the missing half from the stored row of that auth user', async () => {
    const { client, reads } = storedName({
      data: { first_name: 'Old', last_name: 'Lovelace' },
      error: null,
    });
    expect(await resolveFullName(client, 'auth-1', { first_name: 'Ada' })).toEqual({
      fullName: 'Ada Lovelace',
    });
    expect(reads).toEqual([
      ['from', 'profiles'],
      ['select', 'first_name, last_name'],
      ['eq', 'user_id', 'auth-1'],
    ]);
  });

  it('treats a stored null half as empty', async () => {
    const { client } = storedName({ data: { first_name: null, last_name: null }, error: null });
    expect(await resolveFullName(client, 'u', { last_name: 'Lovelace' })).toEqual({
      fullName: 'Lovelace',
    });
  });

  it('gives null when both halves are empty', async () => {
    expect(await resolveFullName(noRead, 'u', { first_name: '', last_name: '' })).toEqual({
      fullName: null,
    });
  });

  it('refuses a derived name over 120', async () => {
    const fields = { first_name: 'a'.repeat(100), last_name: 'b'.repeat(100) };
    expect(await resolveFullName(noRead, 'u', fields)).toEqual({ error: 'invalid' });
  });

  it.each([
    ['an error', { data: null, error: new Error('x') }],
    ['no row', { data: null, error: null }],
  ])('reports a failed read of the stored row on %s', async (_label, result) => {
    expect(await resolveFullName(storedName(result).client, 'u', { first_name: 'Ada' })).toEqual({
      error: 'read-failed',
    });
  });
});
