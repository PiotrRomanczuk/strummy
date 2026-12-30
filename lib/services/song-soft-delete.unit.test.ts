/**
 * softDeleteSong / softDeleteSongs: one RPC per id, refusals named, the count honest.
 * The function's own rules run on the real database in app/api/song/bulk/route.rls.test.ts.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { BulkDeleteIdsSchema, softDeleteSong, softDeleteSongs } from './song-soft-delete';

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn() }),
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

type RpcAnswer = { data: unknown; error: { code: string } | null };

function db(answers: Record<string, RpcAnswer>) {
  const rpc = jest.fn((_fn: string, args: { song_uuid: string }) =>
    Promise.resolve(answers[args.song_uuid])
  );
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

describe('softDeleteSong', () => {
  it('calls the bin function with the song and the caller, and returns null on success', async () => {
    const { client, rpc } = db({ [A]: { data: { success: true }, error: null } });

    expect(await softDeleteSong(client, A, USER)).toBeNull();
    expect(rpc).toHaveBeenCalledWith('soft_delete_song_with_cascade', {
      song_uuid: A,
      user_uuid: USER,
    });
  });

  it.each([
    ['Cannot delete song with active lesson assignments', 'in_active_lesson'],
    ['Song not found or already deleted', 'not_found'],
    ['Only the teacher who added the song or an admin can delete it', 'not_yours'],
    ['Another teacher uses this song', 'not_yours'],
    ['something else', 'failed'],
    [undefined, 'failed'],
  ])('names the refusal "%s" as %s', async (error, reason) => {
    const { client } = db({ [A]: { data: { success: false, error }, error: null } });

    expect(await softDeleteSong(client, A, USER)).toEqual({ id: A, reason });
  });

  it('reports a database error (a caller the function refuses) as failed', async () => {
    const { client } = db({ [A]: { data: null, error: { code: '42501' } } });

    expect(await softDeleteSong(client, A, USER)).toEqual({ id: A, reason: 'failed' });
  });

  it('reports an empty answer as failed', async () => {
    const { client } = db({ [A]: { data: null, error: null } });

    expect(await softDeleteSong(client, A, USER)).toEqual({ id: A, reason: 'failed' });
  });
});

describe('softDeleteSongs', () => {
  it('counts only what was binned and lists the rest', async () => {
    const { client, rpc } = db({
      [A]: { data: { success: true }, error: null },
      [B]: { data: { success: false, error: 'Song not found or already deleted' }, error: null },
    });

    expect(await softDeleteSongs(client, [A, B], USER)).toEqual({
      deletedCount: 1,
      refused: [{ id: B, reason: 'not_found' }],
    });
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe('BulkDeleteIdsSchema', () => {
  it('accepts 1 to 100 ids and nothing else', () => {
    expect(BulkDeleteIdsSchema.safeParse([A]).success).toBe(true);
    expect(BulkDeleteIdsSchema.safeParse([]).success).toBe(false);
    expect(BulkDeleteIdsSchema.safeParse(['nope']).success).toBe(false);
    expect(BulkDeleteIdsSchema.safeParse(Array(101).fill(A)).success).toBe(false);
  });
});
