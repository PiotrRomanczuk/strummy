/**
 * findOrCreateSong: match by title, create a draft when nothing matches, never
 * create in a preview, answer repeats from the cache.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { findOrCreateSong } from './import-csv-songs.helpers';

type Similar = { id: string; title: string; similarity: number };

function db(similar: Similar[] | null, created: { id: string } | null = { id: 'new-song' }) {
  const insert = jest.fn(() => ({
    select: () => ({
      single: () =>
        Promise.resolve({ data: created, error: created ? null : { message: 'db detail' } }),
    }),
  }));
  const rpc = jest.fn(() => Promise.resolve({ data: similar }));
  const client = { rpc, from: jest.fn(() => ({ insert })) } as unknown as SupabaseClient;
  return { client, rpc, insert };
}

const fresh = () => ({
  cache: new Map<string, never>() as never,
  counters: { songsMatched: 0, songsCreated: 0 },
});

describe('findOrCreateSong', () => {
  it('links a confident match and counts it', async () => {
    const { client, insert } = db([{ id: 's1', title: 'Wonderwall', similarity: 0.9 }]);
    const { cache, counters } = fresh();

    const result = await findOrCreateSong(client, 'Wonderwal', 'Oasis', false, cache, counters);

    expect(result).toEqual({
      songId: 's1',
      matchStatus: 'matched',
      matchedTitle: 'Wonderwall',
      matchScore: 0.9,
      songCreated: false,
    });
    expect(counters).toEqual({ songsMatched: 1, songsCreated: 0 });
    expect(insert).not.toHaveBeenCalled();
  });

  it('marks a weak match as low confidence without counting it as matched', async () => {
    const { client } = db([{ id: 's1', title: 'Wonderwall', similarity: 0.4 }]);
    const { cache, counters } = fresh();

    const result = await findOrCreateSong(client, 'Wonder', 'Oasis', false, cache, counters);

    expect(result.matchStatus).toBe('low_confidence');
    expect(counters.songsMatched).toBe(0);
  });

  it.each([[[]], [null]])('creates a draft when nothing matches (%p)', async (similar) => {
    const { client, insert } = db(similar);
    const { cache, counters } = fresh();

    const result = await findOrCreateSong(client, 'New One', 'Someone', false, cache, counters);

    expect(insert).toHaveBeenCalledWith({ title: 'New One', author: 'Someone', is_draft: true });
    expect(result).toMatchObject({ songId: 'new-song', matchStatus: 'new', songCreated: true });
    expect(counters.songsCreated).toBe(1);
  });

  it('creates nothing in a preview', async () => {
    const { client, insert } = db([]);
    const { cache, counters } = fresh();

    const result = await findOrCreateSong(client, 'New One', 'Someone', true, cache, counters);

    expect(insert).not.toHaveBeenCalled();
    expect(result).toEqual({
      songId: undefined,
      matchStatus: 'new',
      matchedTitle: undefined,
      matchScore: undefined,
      songCreated: false,
    });
  });

  it('reports a failed insert with a fixed text, not the database message', async () => {
    const { client } = db([], null);
    const { cache, counters } = fresh();

    const result = await findOrCreateSong(client, 'New One', 'Someone', false, cache, counters);

    expect(result).toEqual({
      matchStatus: 'new',
      songCreated: false,
      error: 'Failed to create song',
    });
    expect(counters.songsCreated).toBe(0);
  });

  it('answers the same title again from the cache, whatever its case', async () => {
    const { client, rpc } = db([{ id: 's1', title: 'Wonderwall', similarity: 0.9 }]);
    const { cache, counters } = fresh();

    await findOrCreateSong(client, 'Wonderwall', 'Oasis', false, cache, counters);
    const again = await findOrCreateSong(client, '  WONDERWALL ', 'Oasis', false, cache, counters);

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(again).toMatchObject({ songId: 's1', matchStatus: 'matched', songCreated: false });
  });
});
