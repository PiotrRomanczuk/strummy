/**
 * getRepertoireSongs: what the dev database cannot show. More than one page of
 * rows, a failing query (the whole load must fail, never return partial
 * statistics) and a student listed twice for a song, which a unique constraint
 * keeps out. The joined rows: repertoire-stats-queries.rls.test.ts.
 */

import { createClient } from '@/lib/supabase/server';
import { analysisRow, songRow } from '@/lib/repertoire-stats/repertoire-song.fixture';

import { getRepertoireSongs } from './repertoire-stats-queries';

jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('react', () => ({ ...jest.requireActual('react'), cache: <T>(fn: T) => fn }));

const TABLES = ['songs', 'song_analyses', 'song_transcriptions', 'student_repertoire'] as const;
type Table = (typeof TABLES)[number];
type Failure = { table: Table; fromRow: number };

/**
 * Serves the rows of each table a page at a time, at most 1000, as the API
 * does. Without an order the pages do not fit together, so the later ones come
 * from the list turned round.
 */
function serve(tables: Partial<Record<Table, unknown[]>>, failure?: Failure) {
  const from = (table: Table) => {
    const rows = tables[table] ?? [];
    let isOrdered = false;
    const chain = {
      select: () => chain,
      is: () => chain,
      order: () => {
        isOrdered = true;
        return chain;
      },
      range: async (first: number, last: number) => {
        if (failure?.table === table && failure.fromRow === first) {
          return { data: null, error: { message: 'boom' } };
        }
        const list = isOrdered || first === 0 ? rows : [...rows].reverse();
        return { data: list.slice(first, Math.min(last + 1, first + 1000)), error: null };
      },
    };
    return chain;
  };
  (createClient as jest.Mock).mockResolvedValue({ from });
}

const songIds = (count: number) => Array.from({ length: count }, (_, i) => `song-${i}`);

describe('getRepertoireSongs', () => {
  it('reads every table past the first 1000 rows', async () => {
    const ids = songIds(2001);
    serve({
      songs: ids.map((id) => songRow({ id, title: id })),
      song_analyses: ids.map((song_id) => analysisRow({ song_id })),
      song_transcriptions: ids.map((song_id) => ({ song_id, note_count: 5, stats: {} })),
      student_repertoire: ids.map((song_id) => ({ song_id, student_id: 'student-1' })),
    });

    const songs = await getRepertoireSongs();

    expect(songs).toHaveLength(ids.length);
    expect(new Set(songs.map((song) => song.id))).toEqual(new Set(ids));
    const incomplete = songs.filter(
      (song) =>
        song.measured?.bpm !== 87.2 || song.transcription?.notes !== 5 || song.students !== 1
    );
    expect(incomplete).toEqual([]);
  });

  it('counts a student once per song, and each song on its own', async () => {
    const row = (song_id: string, student_id: string) => ({ song_id, student_id });
    serve({
      songs: songIds(3).map((id) => songRow({ id, title: id })),
      student_repertoire: [
        row('song-0', 'student-1'),
        row('song-1', 'student-1'),
        row('song-0', 'student-2'),
        row('song-0', 'student-1'),
      ],
    });

    const counts = (await getRepertoireSongs()).map(({ id, students }) => [id, students]);

    expect(counts).toEqual([
      ['song-0', 2],
      ['song-1', 1],
      ['song-2', 0],
    ]);
  });

  it.each(TABLES)('throws when the %s query fails', async (table) => {
    serve({}, { table, fromRow: 0 });
    await expect(getRepertoireSongs()).rejects.toThrow(
      `Repertoire statistics: ${table} fetch failed`
    );
  });

  it('throws when a later page fails, instead of counting the first one only', async () => {
    const songs = songIds(1001).map((id) => songRow({ id }));
    serve({ songs }, { table: 'songs', fromRow: 1000 });
    await expect(getRepertoireSongs()).rejects.toThrow('Repertoire statistics: songs fetch failed');
  });
});
