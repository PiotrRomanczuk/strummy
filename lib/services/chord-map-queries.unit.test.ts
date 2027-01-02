/**
 * chord-map-queries: chord fields that do not read, and reads that fail. Which
 * songs the database gives is in chord-map-queries.rls.test.ts.
 */

import { getChordMapCatalogue, getKnownShapes, getNewShapes } from './chord-map-queries';

type Result = { data: unknown[] | null; error: { message: string; code?: string } | null };

const results = new Map<string, Result>();

/** A chainable query that resolves to the table's canned result. */
function query(table: string) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'neq', 'order', 'range']) {
    builder[method] = () => builder;
  }
  builder.then = (resolve: (r: Result) => unknown) =>
    resolve(results.get(table) ?? { data: [], error: null });
  return builder;
}

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(async () => ({ from: (table: string) => query(table) })),
}));

jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn() },
  createLogger: () => ({ error: jest.fn() }),
}));

beforeEach(() => results.clear());

describe('getChordMapCatalogue', () => {
  it('leaves out songs whose chord field is a tab, a word or empty', async () => {
    const song = (id: string, chords: string | null) => ({
      id,
      title: id,
      author: null,
      category: null,
      chords,
    });
    results.set('songs', {
      data: [
        song('chords', 'Em7 G Dsus4 A7sus4'),
        song('tab', 'e|--0--|\nB|--0--|'),
        song('word', 'Various'),
        song('blank', ' '),
        song('empty', null),
      ],
      error: null,
    });

    expect(await getChordMapCatalogue()).toEqual([
      { id: 'chords', title: 'chords', author: null, shapes: ['Em', 'G', 'D', 'A'] },
    ]);
  });

  it('throws when the read fails', async () => {
    results.set('songs', { data: null, error: { message: 'boom' } });
    await expect(getChordMapCatalogue()).rejects.toThrow('boom');
  });
});

describe('getKnownShapes', () => {
  it('skips songs whose chord field does not read, and does not count them', async () => {
    results.set('lesson_songs', {
      data: [
        { song_id: 'a', songs: { chords: 'Various' } },
        { song_id: 'b', songs: { chords: 'E A' } },
        { song_id: 'c', songs: { chords: null } },
        // A song the reader may not see comes without its row.
        { song_id: 'd', songs: null },
      ],
      error: null,
    });

    expect(await getKnownShapes('student-1')).toEqual({ shapes: ['E', 'A'], songCount: 1 });
  });

  it.each(['lesson_songs', 'student_repertoire'])(
    'throws instead of reporting no songs when %s cannot be read',
    async (table) => {
      results.set(table, { data: null, error: { message: 'denied', code: '42501' } });
      await expect(getKnownShapes('student-1')).rejects.toThrow('denied');
    }
  );
});

describe('getNewShapes', () => {
  const song = { id: 'current', chords: 'Am F C G' };

  it.each(['Various', null])('is null when the song’s chord field is %p', async (chords) => {
    expect(await getNewShapes({ id: 'x', chords }, 'student-1')).toBeNull();
  });

  it('is null, not "all new", when the songs of the student cannot be read', async () => {
    // Positive control: with a readable, empty history every shape is new.
    expect(await getNewShapes(song, 'student-1')).toEqual(['Am', 'F', 'C', 'G']);

    results.set('lesson_songs', { data: null, error: { message: 'timeout' } });
    expect(await getNewShapes(song, 'student-1')).toBeNull();
  });
});
