/**
 * findOrCreateSong: match by title, create a draft when nothing matches, never
 * create in a preview, answer repeats from the cache.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { addToRepertoire, findOrCreateSong } from './import-csv-songs.helpers';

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

describe('addToRepertoire', () => {
  type Answer = { data: { id: string }[] | null; error: { code: string } | null };

  function repertoire(upsert: Answer, revive: Answer = { data: [], error: null }) {
    const update = jest.fn(() => {
      const chain = { eq: () => chain, select: () => Promise.resolve(revive) };
      return chain;
    });
    const upsertFn = jest.fn(() => ({ select: () => Promise.resolve(upsert) }));
    const client = {
      from: jest.fn(() => ({ upsert: upsertFn, update })),
    } as unknown as SupabaseClient;
    return { client, upsertFn, update };
  }

  it('adds a new entry as "to learn" without overwriting an existing one', async () => {
    const { client, upsertFn, update } = repertoire({ data: [{ id: 'r1' }], error: null });

    expect(await addToRepertoire(client, 'student', 'song', 'teacher')).toBe('added');
    expect(upsertFn).toHaveBeenCalledWith(
      expect.objectContaining({ student_id: 'student', song_id: 'song', assigned_by: 'teacher' }),
      { onConflict: 'student_id,song_id', ignoreDuplicates: true }
    );
    expect(update).not.toHaveBeenCalled();
  });

  it.each([[[]], [null]])('keeps an entry the student already has (%p)', async (rows) => {
    const { client, update } = repertoire({ data: rows, error: null });

    expect(await addToRepertoire(client, 'student', 'song', 'teacher')).toBe('kept');
    expect(update).toHaveBeenCalledWith({ is_active: true });
  });

  it('counts an entry the student had removed as added again', async () => {
    const { client } = repertoire({ data: [], error: null }, { data: [{ id: 'r1' }], error: null });

    expect(await addToRepertoire(client, 'student', 'song', 'teacher')).toBe('added');
  });

  it('fails when the insert or the reactivation is refused', async () => {
    const refused = { data: null, error: { code: '42501' } };

    expect(await addToRepertoire(repertoire(refused).client, 's', 'g', 't')).toBe('failed');
    expect(
      await addToRepertoire(repertoire({ data: [], error: null }, refused).client, 's', 'g', 't')
    ).toBe('failed');
  });
});
