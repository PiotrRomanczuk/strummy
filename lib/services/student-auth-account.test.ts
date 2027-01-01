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
  /** Answers to the second and later upserts (after the orphan cleanup). */
  retryError?: { message: string } | null;
  orphan?: { id: string } | null;
  createError?: { message: string } | null;
  pages?: number;
}) {
  let upserts = 0;
  const calls: Call[] = [];
  const done = (result: unknown) => Promise.resolve(result);
  const chain = (table: string) => ({
    upsert: (row: unknown) => {
      calls.push(['upsert', table, row]);
      upserts++;
      return done({
        error: upserts === 1 ? (answers.upsertError ?? null) : (answers.retryError ?? null),
      });
    },
    select: () => ({
      eq: () => ({ single: () => done({ data: answers.orphan ?? null }) }),
    }),
    update: (values: unknown) => ({
      eq: (column: string, value: unknown) => {
        calls.push(['update', table, values, column, value]);
        return done({ error: null });
      },
    }),
    delete: () => ({
      eq: (column: string, value: unknown) => {
        calls.push(['delete', table, column, value]);
        return done({ error: null });
      },
    }),
  });
  const client = {
    from: (table: string) => chain(table),
    auth: {
      admin: {
        listUsers: ({ page }: { page: number }) =>
          done({
            data: {
              users:
                page === 1
                  ? (answers.users ?? [])
                  : page <= (answers.pages ?? 1)
                    ? [{ id: `other-${page}`, email: `other-${page}@example.com` }]
                    : [],
            },
            error: null,
          }),
        generateLink: (options: unknown) => {
          calls.push(['generateLink', options]);
          return done({
            data: { user: answers.linkUser ?? null },
            error: answers.linkError ?? null,
          });
        },
        createUser: (options: unknown) => {
          calls.push(['createUser', options]);
          return done(
            answers.createError
              ? { data: { user: null }, error: answers.createError }
              : { data: { user: { id: 'created-auth-id' } }, error: null }
          );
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

  it('pages through accounts and gives up after the fifth page', async () => {
    const { client } = fakeAdmin({
      users: [{ id: 'other-1', email: 'other-1@example.com' }],
      pages: 9,
      linkUser: { id: 'linked', email_confirmed_at: '2026-01-01' },
    });
    await expect(findOrCreateAuthUser(client, 'new@example.com')).resolves.toBe('linked');
  });

  it('throws when neither the link nor createUser gives an account', async () => {
    const failed = fakeAdmin({ linkError: { message: 'nope' }, createError: { message: 'taken' } });
    await expect(findOrCreateAuthUser(failed.client, 'x@example.com')).rejects.toThrow(
      'Failed to create/find user: taken'
    );
    const empty = fakeAdmin({});
    await expect(findOrCreateAuthUser(empty.client, 'x@example.com')).rejects.toThrow(
      'Could not obtain user ID for shadow user'
    );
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

  describe('duplicate address (orphan profile)', () => {
    const duplicate = { code: '23505', message: 'duplicate key profiles_email_key' };

    it('renames the orphan, moves its lessons and assignments, then deletes it', async () => {
      const { client, calls } = fakeAdmin({ upsertError: duplicate, orphan: { id: 'orphan-1' } });
      await upsertStudentProfile(client, 'auth-1', 'ann@example.com');
      const names = calls.map(([name, table]) => `${name}:${table}`);
      expect(names).toEqual([
        'upsert:profiles',
        'update:profiles',
        'upsert:profiles',
        'update:lessons',
        'update:lessons',
        'update:assignments',
        'update:assignments',
        'delete:profiles',
      ]);
      expect(calls).toContainEqual(['delete', 'profiles', 'id', 'orphan-1']);
    });

    it('does nothing more when the address belongs to the same profile', async () => {
      const { client, calls } = fakeAdmin({ upsertError: duplicate, orphan: { id: 'auth-1' } });
      await upsertStudentProfile(client, 'auth-1', 'ann@example.com');
      expect(calls).toHaveLength(1);
    });

    it('throws when the profile cannot be written after the cleanup', async () => {
      const { client } = fakeAdmin({
        upsertError: duplicate,
        orphan: { id: 'orphan-1' },
        retryError: { message: 'still taken' },
      });
      await expect(upsertStudentProfile(client, 'auth-1', 'ann@example.com')).rejects.toThrow(
        'Failed to create profile after cleanup: still taken'
      );
    });
  });
});
