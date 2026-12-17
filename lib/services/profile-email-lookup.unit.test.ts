import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { findProfileByEmail, normalizeEmail } from './profile-email-lookup';

type Row = { id: string; email: string | null; invite_email: string | null; is_student: boolean };

/**
 * A fake client over an in-memory profiles table. `eq` compares exactly, like
 * `invite_email` (text) does in Postgres — so a test that passes here proves
 * the lookup normalises before it asks.
 */
function fakeClient(rows: Row[], failOn?: string) {
  const calls: Array<[string, unknown]> = [];
  const from = () => {
    const filters: Array<[string, unknown]> = [];
    const chain = {
      select: () => chain,
      eq: (column: keyof Row, value: unknown) => {
        filters.push([column, value]);
        calls.push([column, value]);
        return chain;
      },
      limit: () => chain,
      maybeSingle: async () => {
        if (failOn && filters.some(([column]) => column === failOn)) {
          return { data: null, error: { message: 'boom' } };
        }
        const hit = rows.find((r) => filters.every(([c, v]) => r[c as keyof Row] === v));
        return {
          data: hit ? { id: hit.id, is_student: hit.is_student, is_parent: false } : null,
          error: null,
        };
      },
    };
    return chain;
  };
  return { client: { from } as unknown as SupabaseClient<Database>, calls };
}

describe('normalizeEmail', () => {
  it('trims and lower-cases', () => {
    expect(normalizeEmail('  Jan.Kowalski@Example.COM ')).toBe('jan.kowalski@example.com');
  });
});

describe('findProfileByEmail', () => {
  const invited: Row = {
    id: 'shadow-1',
    email: 'shadow_1@placeholder.com',
    invite_email: 'jan.kowalski@example.com',
    is_student: true,
  };
  const real: Row = {
    id: 'real-1',
    email: 'jan.kowalski@example.com',
    invite_email: null,
    is_student: true,
  };

  it('finds a student invited through invite_email, whatever the case typed', async () => {
    const { client } = fakeClient([invited]);
    expect(await findProfileByEmail(client, ' Jan.Kowalski@Example.com')).toEqual({
      id: 'shadow-1',
      is_student: true,
      is_parent: false,
    });
  });

  it('prefers the real address over an invited one', async () => {
    const { client } = fakeClient([invited, real]);
    expect((await findProfileByEmail(client, 'jan.kowalski@example.com'))?.id).toBe('real-1');
  });

  it('returns non-students too, flagged, so callers can refuse them', async () => {
    const { client } = fakeClient([{ ...real, is_student: false }]);
    expect(await findProfileByEmail(client, 'jan.kowalski@example.com')).toMatchObject({
      id: 'real-1',
      is_student: false,
    });
  });

  it('returns null when nothing matches', async () => {
    const { client } = fakeClient([real]);
    expect(await findProfileByEmail(client, 'someone@example.com')).toBeNull();
  });

  it('does not query for an empty address', async () => {
    const { client, calls } = fakeClient([real]);
    expect(await findProfileByEmail(client, '   ')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('throws on a lookup error instead of reporting no match', async () => {
    const { client } = fakeClient([], 'invite_email');
    await expect(findProfileByEmail(client, 'jan@example.com')).rejects.toThrow(
      'Profile lookup by invite_email failed: boom'
    );
  });
});
