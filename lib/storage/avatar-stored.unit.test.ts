import { storedAvatarUrl } from './avatar-stored';

/** A hand-built client: records the filters and answers the one read. */
const fakeClient = (row: { avatar_url: string | null } | null) => {
  const calls: unknown[][] = [];
  const query = {
    select: (...args: unknown[]) => (calls.push(['select', ...args]), query),
    eq: (...args: unknown[]) => (calls.push(['eq', ...args]), query),
    maybeSingle: async () => ({ data: row, error: null }),
  };
  const client = { from: (table: string) => (calls.push(['from', table]), query) };
  return { client: client as unknown as Parameters<typeof storedAvatarUrl>[0], calls };
};

describe('storedAvatarUrl', () => {
  it('reads the picture address of the caller by auth user id', async () => {
    const { client, calls } = fakeClient({ avatar_url: 'https://cdn.example.com/a.png' });
    expect(await storedAvatarUrl(client, 'auth-1')).toBe('https://cdn.example.com/a.png');
    expect(calls).toEqual([
      ['from', 'profiles'],
      ['select', 'avatar_url'],
      ['eq', 'user_id', 'auth-1'],
    ]);
  });

  it.each([
    ['no row', null],
    ['no picture', { avatar_url: null }],
  ])('gives null for %s', async (_label, row) => {
    expect(await storedAvatarUrl(fakeClient(row).client, 'auth-1')).toBeNull();
  });
});
