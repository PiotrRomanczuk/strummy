/**
 * The difficulty filter picks song ids by the rules in lib/music-theory/song-difficulty.ts from the
 * `song_difficulty_metrics()` RPC, and must read past PostgREST's 1000-row page.
 */
import { getSongDifficultyMetrics, getSongIdsByDifficulty } from './song-difficulty-queries';

const mockMaybeSingle = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(async () => ({
    rpc: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }),
  })),
}));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn() } }));

type Row = {
  song_id: string;
  barre_share: number | null;
  chord_changes_per_bar: number | null;
  strum_off_beat: number | null;
  strum_sixteenths: number | null;
  chord_count: number | null;
};

const row = (song_id: string, over: Partial<Row> = {}): Row => ({
  song_id,
  barre_share: 0.4,
  chord_changes_per_bar: 1,
  strum_off_beat: 0.6,
  strum_sixteenths: 0.3,
  chord_count: 5,
  ...over,
});

function client(pages: Array<{ data: Row[] | null; error: { message: string } | null }>) {
  const ranges: Array<[number, number]> = [];
  const rpcNames: string[] = [];
  const supabase = {
    rpc: (name: string) => {
      rpcNames.push(name);
      return {
        order: () => ({
          range: async (from: number, to: number) => {
            ranges.push([from, to]);
            return pages[ranges.length - 1] ?? { data: [], error: null };
          },
        }),
      };
    },
  };
  return { supabase: supabase as never, ranges, rpcNames };
}

describe('getSongIdsByDifficulty', () => {
  it('keeps the songs that pass the rule, and leaves out unmeasured values', async () => {
    const { supabase, rpcNames } = client([
      {
        data: [
          row('open-chords', { barre_share: 0 }),
          row('some-barre', { barre_share: 0.2 }),
          row('unmeasured', { barre_share: null }),
        ],
        error: null,
      },
    ]);
    expect(await getSongIdsByDifficulty(supabase, 'no_barre')).toEqual(['open-chords']);
    expect(rpcNames).toEqual(['song_difficulty_metrics']);
  });

  it('applies the strum rule to both numbers', async () => {
    const { supabase } = client([
      {
        data: [
          row('steady', { strum_off_beat: 0.45, strum_sixteenths: 0.1 }),
          row('syncopated', { strum_off_beat: 0.7, strum_sixteenths: 0.1 }),
          row('busy', { strum_off_beat: 0.45, strum_sixteenths: 0.4 }),
        ],
        error: null,
      },
    ]);
    expect(await getSongIdsByDifficulty(supabase, 'steady_strum')).toEqual(['steady']);
  });

  it('reads past the 1000-row page', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => row(`a${i}`, { chord_changes_per_bar: 2 }));
    const { supabase, ranges } = client([
      { data: full, error: null },
      { data: [row('last', { chord_changes_per_bar: 0.5 })], error: null },
    ]);
    expect(await getSongIdsByDifficulty(supabase, 'easy_changes')).toEqual(['last']);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it('throws when the query fails, so the list shows its error instead of every song', async () => {
    const { supabase } = client([{ data: null, error: { message: 'boom' } }]);
    await expect(getSongIdsByDifficulty(supabase, 'no_barre')).rejects.toThrow(
      'song difficulty filter query failed: boom'
    );
  });
});

describe('getSongDifficultyMetrics', () => {
  beforeEach(() => mockMaybeSingle.mockReset());

  it('maps the row to metrics', async () => {
    mockMaybeSingle.mockResolvedValue({ data: row('s', { strum_off_beat: null }), error: null });
    expect(await getSongDifficultyMetrics('s')).toEqual({
      barreShare: 0.4,
      chordChangesPerBar: 1,
      strumOffBeat: null,
      strumSixteenths: 0.3,
      chordCount: 5,
    });
  });

  it('is null for a song without analysis or on an error', async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await getSongDifficultyMetrics('s')).toBeNull();
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    expect(await getSongDifficultyMetrics('s')).toBeNull();
  });
});
