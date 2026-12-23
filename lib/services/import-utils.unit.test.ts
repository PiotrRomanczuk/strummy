import type { SupabaseClient } from '@supabase/supabase-js';
import { createShadowStudent } from './import-utils';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

function clientCapturingInsert() {
  const insert = jest.fn((_row: { id: string }) => Promise.resolve({ error: null }));
  return { insert, client: { from: () => ({ insert }) } as unknown as SupabaseClient };
}

describe('createShadowStudent', () => {
  it('stores the address in invite_email too, so the student can be invited (OP 1498)', async () => {
    const { insert, client } = clientCapturingInsert();

    const result = await createShadowStudent(' Ola@Example.com ', 'Ola', 'Nowak', client);

    // The id comes from the inserted row, not from reading it back.
    expect(result).toEqual({ success: true, profileId: insert.mock.calls[0][0].id });
    expect(result.profileId).toMatch(/^[0-9a-f-]{36}$/);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'ola@example.com',
        invite_email: 'ola@example.com',
        is_shadow: true,
        user_id: null,
      })
    );
  });
});
