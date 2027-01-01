import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { inviteMetadataFor } from './invite-metadata';

jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));

type Result = { data: { full_name: string | null } | null; error: { message: string } | null };

const adminReturning = (result: Result | Error) => {
  const eq = jest.fn().mockReturnValue({
    maybeSingle: () => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)),
  });
  const select = jest.fn().mockReturnValue({ eq });
  const from = jest.fn().mockReturnValue({ select });
  return { admin: { from } as unknown as SupabaseClient<Database>, from, eq };
};

describe('inviteMetadataFor', () => {
  it("returns the inviter's name under a key handle_new_user does not read", async () => {
    const { admin, from, eq } = adminReturning({
      data: { full_name: '  Piotr Nowak ' },
      error: null,
    });
    await expect(inviteMetadataFor(admin, 'auth-1')).resolves.toEqual({
      inviter_name: 'Piotr Nowak',
      password_pending: true,
    });
    expect(from).toHaveBeenCalledWith('profiles');
    expect(eq).toHaveBeenCalledWith('user_id', 'auth-1');
  });

  it('returns nothing for a blank name, so the template stays neutral', async () => {
    const { admin } = adminReturning({ data: { full_name: ' ' }, error: null });
    await expect(inviteMetadataFor(admin, 'auth-1')).resolves.toEqual({ password_pending: true });
  });

  it('never blocks the invite when the lookup fails', async () => {
    const failed = adminReturning({ data: null, error: { message: 'boom' } });
    await expect(inviteMetadataFor(failed.admin, 'auth-1')).resolves.toEqual({
      password_pending: true,
    });
    const threw = adminReturning(new Error('network'));
    await expect(inviteMetadataFor(threw.admin, 'auth-1')).resolves.toEqual({
      password_pending: true,
    });
  });

  it('marks a teacher for the text of the mail, also without a name or after a failed lookup', async () => {
    const named = adminReturning({ data: { full_name: 'Ola' }, error: null });
    await expect(inviteMetadataFor(named.admin, 'auth-1', true)).resolves.toEqual({
      inviter_name: 'Ola',
      invited_as_teacher: true,
      password_pending: true,
    });
    const threw = adminReturning(new Error('network'));
    await expect(inviteMetadataFor(threw.admin, 'auth-1', true)).resolves.toEqual({
      invited_as_teacher: true,
      password_pending: true,
    });
  });
});
