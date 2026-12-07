/**
 * @jest-environment node
 *
 * lib/services/student-auth-account.ts — the student sign-in account helpers
 * moved out of the dashboard server actions. They take the admin client as an
 * argument; here it is a hand-made stand-in that records the calls, so no
 * module is mocked.
 */
import { findOrCreateAuthUser, upsertStudentProfile } from './student-auth-account';

type Call = [string, ...unknown[]];

function fakeAdmin(answers: {
  users?: { id: string; email: string }[];
  linkError?: { message: string } | null;
  linkUser?: { id: string; email_confirmed_at: string | null } | null;
  upsertError?: { code: string; message: string } | null;
}) {
  const calls: Call[] = [];
  const done = (result: unknown) => Promise.resolve(result);
  const chain = (table: string) => ({
    upsert: (row: unknown) => {
      calls.push(['upsert', table, row]);
      return done({ error: answers.upsertError ?? null });
    },
  });
  const client = {
    from: (table: string) => chain(table),
    auth: {
      admin: {
        listUsers: ({ page }: { page: number }) =>
          done({ data: { users: page === 1 ? (answers.users ?? []) : [] }, error: null }),
        generateLink: (options: unknown) => {
          calls.push(['generateLink', options]);
          return done({
            data: { user: answers.linkUser ?? null },
            error: answers.linkError ?? null,
          });
        },
        createUser: (options: unknown) => {
          calls.push(['createUser', options]);
          return done({ data: { user: { id: 'created-auth-id' } }, error: null });
        },
        updateUserById: (id: string, data: unknown) => {
          calls.push(['updateUserById', id, data]);
          return done({ error: null });
        },
      },
    },
  };
  return { client: client as unknown as Parameters<typeof findOrCreateAuthUser>[0], calls };
}

describe('findOrCreateAuthUser', () => {
  it('returns an existing account, matching the address without case', async () => {
    const { client, calls } = fakeAdmin({ users: [{ id: 'existing', email: 'Ann@Example.com' }] });
    await expect(findOrCreateAuthUser(client, 'ann@example.com')).resolves.toBe('existing');
    expect(calls).toEqual([]);
  });

  it('confirms the address of a new account made through a magic link', async () => {
    const { client, calls } = fakeAdmin({ linkUser: { id: 'linked', email_confirmed_at: null } });
    await expect(findOrCreateAuthUser(client, 'new@example.com')).resolves.toBe('linked');
    expect(calls).toContainEqual(['updateUserById', 'linked', { email_confirm: true }]);
  });

  it('falls back to createUser when the link cannot be made', async () => {
    const { client, calls } = fakeAdmin({ linkError: { message: 'nope' } });
    await expect(findOrCreateAuthUser(client, 'new@example.com')).resolves.toBe('created-auth-id');
    expect(calls.map(([name]) => name)).toEqual(['generateLink', 'createUser']);
  });
});

describe('upsertStudentProfile', () => {
  it('upserts a student-only profile', async () => {
    const { client, calls } = fakeAdmin({});
    await upsertStudentProfile(client, 'auth-1', 'ann@example.com');
    expect(calls).toEqual([
      [
        'upsert',
        'profiles',
        expect.objectContaining({ id: 'auth-1', is_student: true, is_admin: false }),
      ],
    ]);
  });

  it('throws on an error other than a duplicate address', async () => {
    const { client } = fakeAdmin({ upsertError: { code: '42501', message: 'denied' } });
    await expect(upsertStudentProfile(client, 'auth-1', 'ann@example.com')).rejects.toThrow(
      'Failed to ensure shadow profile exists'
    );
  });
});
