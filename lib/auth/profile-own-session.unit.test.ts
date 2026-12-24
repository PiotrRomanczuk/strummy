/**
 * @jest-environment node
 *
 * What the answer means only. Whom RLS lets an admin change, and whom the audit
 * log then names, runs on the real database: app/actions/admin/lockout.rls.test.ts.
 * The client is faked at the `@supabase/ssr` boundary, not by mocking lib/supabase.
 */
import { createServerClient } from '@supabase/ssr';

import { updateProfileOnOwnSession } from './profile-own-session';

const mockWarn = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ warn: (...a: unknown[]) => mockWarn(...a) }),
}));
jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));
jest.mock('next/headers', () => ({
  cookies: jest.fn().mockResolvedValue({ get: jest.fn(), getAll: jest.fn(() => []) }),
}));

const CHANGES = { failed_login_attempts: 0 };

/** The session client, answering every update with `answer`. */
const sessionAnswers = (answer: { data: unknown; error: unknown }) => {
  const select = jest.fn().mockResolvedValue(answer);
  const eq = jest.fn(() => ({ select }));
  const update = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ update }));
  jest.mocked(createServerClient).mockReturnValue({ from } as never);
  return { from, update, eq };
};

describe('updateProfileOnOwnSession', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = 'http://localhost:1';
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = 'anon';
  });

  it('changes exactly the one profile', async () => {
    const { from, update, eq } = sessionAnswers({ data: [{ id: 'p1' }], error: null });
    await expect(updateProfileOnOwnSession('p1', CHANGES)).resolves.toBe(true);
    expect(from).toHaveBeenCalledWith('profiles');
    expect(update).toHaveBeenCalledWith(CHANGES);
    expect(eq).toHaveBeenCalledWith('id', 'p1');
  });

  it('a profile the person does not see was not changed', async () => {
    sessionAnswers({ data: [], error: null });
    await expect(updateProfileOnOwnSession('p1', CHANGES)).resolves.toBe(false);
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('a refused change was not made, and the log has its code', async () => {
    sessionAnswers({ data: null, error: { code: '42501', message: 'secret' } });
    await expect(updateProfileOnOwnSession('p1', CHANGES)).resolves.toBe(false);
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { code: '42501' });
  });
});
