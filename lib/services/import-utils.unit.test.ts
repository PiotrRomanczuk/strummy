import type { SupabaseClient } from '@supabase/supabase-js';
import { createShadowStudent, SHADOW_CREATE_FAILED } from './import-utils';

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

  it('reports a failed insert with fixed text, not the database message', async () => {
    const insert = jest.fn(() =>
      Promise.resolve({ error: { code: '23505', message: 'duplicate key value violates "x"' } })
    );
    const client = { from: () => ({ insert }) } as unknown as SupabaseClient;

    const result = await createShadowStudent('ola@example.com', 'Ola', 'Nowak', client);

    expect(result).toEqual({ success: false, error: SHADOW_CREATE_FAILED });
    expect(JSON.stringify(result)).not.toContain('duplicate key');
  });
});
