/**
 * What the exercise library does without the database: page ranges, the search pattern, a stored row as the screen
 * shows it, and a failed query. Filters, pages and order are tested in lib/services/song-exercises.rls.test.ts.
 */
import { createClient } from '@/lib/supabase/server';

import {
  exerciseFromRow,
  listExerciseSongs,
  listExercisesOfSong,
  listSongExercises,
  nameSearchPattern,
  pageRange,
} from '../song-exercises';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));

/** A client whose every query fails with `error`, whatever it asks for. */
function failingClient(error: { message: string; code?: string }) {
  const query: object = new Proxy(
    {},
    {
      get: (_target, step) =>
        step === 'then'
          ? (resolve: (answer: unknown) => unknown) => resolve({ data: null, error, count: null })
          : () => query,
    }
  );
  jest.mocked(createClient).mockResolvedValue({ from: () => query } as never);
}

describe('a failed query', () => {
  it('is a load error for the library, not an empty one, and only its code is logged', async () => {
    failingClient({ message: 'boom', code: '57014' });
    expect(await listSongExercises({ page: 1, q: 'Kowalski riff' })).toEqual({ ok: false });
    const { logger } = jest.requireMock('@/lib/logger');
    expect(logger.error.mock.calls).toEqual([[expect.any(String), { code: '57014' }]]);
  });

  it('leaves the song filter and the exercises of one song empty', async () => {
    failingClient({ message: 'boom' });
    expect(await listExerciseSongs()).toEqual([]);
    expect(await listExercisesOfSong('song-1')).toEqual([]);
  });
});

describe('query helpers', () => {
  it('pages 25 at a time, inclusive at both ends', () => {
    expect(pageRange(1)).toEqual([0, 24]);
    expect(pageRange(2)).toEqual([25, 49]);
  });

  it('searches for the characters a teacher typed, not for patterns', () => {
    expect(nameSearchPattern('riff')).toBe('%riff%');
    expect(nameSearchPattern('a\\b')).toBe('%a\\\\b%');
  });
});

const ID = '62a9c235-aed2-4912-a78b-0f079079ac92';
const row = (songs: unknown) => ({
  id: ID,
  song_id: ID,
  part_n: 2,
  name: 'Riff',
  kind: 'riff',
  tempo_percent: 75,
  source: 'recording',
  note: 'slowly',
  created_at: '2026-11-26T10:00:00Z',
  songs,
});

describe('exerciseFromRow', () => {
  it('maps a row with its song', () => {
    expect(
      exerciseFromRow(row({ title: 'Come Together', author: 'The Beatles', deleted_at: null }))
    ).toEqual({
      id: ID,
      songId: ID,
      songTitle: 'Come Together',
      songAuthor: 'The Beatles',
      partN: 2,
      name: 'Riff',
      kind: 'riff',
      tempoPercent: 75,
      source: 'recording',
      note: 'slowly',
      createdAt: '2026-11-26T10:00:00Z',
    });
  });

  it('takes the song out of a one-item array', () => {
    const song = { title: 'A', author: null, deleted_at: null };
    expect(exerciseFromRow(row([song]))?.songTitle).toBe('A');
  });

  it('drops an exercise of a deleted song and a row that does not parse', () => {
    expect(exerciseFromRow(row({ title: 'A', author: null, deleted_at: '2026-11-01' }))).toBeNull();
    expect(exerciseFromRow({ id: 1 })).toBeNull();
  });
});
