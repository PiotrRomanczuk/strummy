import type { User } from '@supabase/supabase-js';
import { toSessionUser } from './session-user';

const ACCOUNT = {
  id: 'account-1',
  email: 'anna@example.test',
  email_confirmed_at: '2026-12-01T10:00:00Z',
  user_metadata: { first_name: 'Anna', password_pending: true },
  identities: [
    {
      id: 'identity-1',
      provider: 'email',
      created_at: '2026-12-01T10:00:00Z',
      last_sign_in_at: '2026-12-02T10:00:00Z',
    },
  ],
} as unknown as User;

describe('toSessionUser', () => {
  it('keeps the account id, address, metadata and sign-in methods', () => {
    expect(toSessionUser(ACCOUNT)).toEqual({
      id: 'account-1',
      email: 'anna@example.test',
      emailVerified: true,
      metadata: { first_name: 'Anna', password_pending: true },
      identities: [
        {
          id: 'identity-1',
          provider: 'email',
          createdAt: '2026-12-01T10:00:00Z',
          lastSignInAt: '2026-12-02T10:00:00Z',
        },
      ],
    });
  });

  it('reads an unconfirmed account without metadata or identities as empty, not undefined', () => {
    const bare = { id: 'account-2' } as unknown as User;
    expect(toSessionUser(bare)).toEqual({
      id: 'account-2',
      email: undefined,
      emailVerified: false,
      metadata: {},
      identities: [],
    });
  });
});
