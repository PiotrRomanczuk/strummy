import type { SupabaseClient } from '@supabase/supabase-js';
import { createShadowStudent } from './import-utils';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

function clientCapturingInsert() {
  const insert = jest.fn(() => ({
    select: () => ({ single: () => Promise.resolve({ data: { id: 'p1' }, error: null }) }),
  }));
  return { insert, client: { from: () => ({ insert }) } as unknown as SupabaseClient };
}

describe('createShadowStudent', () => {
  it('stores the address in invite_email too, so the student can be invited (OP 1498)', async () => {
    const { insert, client } = clientCapturingInsert();

    const result = await createShadowStudent(' Ola@Example.com ', 'Ola', 'Nowak', client);

    expect(result).toEqual({ success: true, profileId: 'p1' });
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
