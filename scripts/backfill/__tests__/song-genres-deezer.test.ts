import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchPaged } from '@/lib/services/paged-rows';
import { songsToAsk } from '@/lib/services/song-suggestions';

import { parseArgs, proposeAll } from '../2026-12-song-genres-deezer';

jest.mock('@/lib/services/paged-rows', () => ({ fetchPaged: jest.fn() }));
jest.mock('@/lib/services/song-suggestions', () => ({
  songsToAsk: jest.fn(),
  savePending: jest.fn(),
}));

const row = (
  id: string,
  author: string,
  category: string | null,
  lyrics: string | null = null
) => ({
  id,
  title: `Song ${id}`,
  author,
  category,
  lyrics_with_chords: lyrics,
});

describe('song genres from Deezer — arguments', () => {
  it('needs the file and exactly one of --dry-run and --commit', () => {
    expect(parseArgs(['--file', 'g.json', '--dry-run'])).toEqual({
      file: 'g.json',
      commit: false,
      remote: false,
    });
    expect(parseArgs(['--file', 'g.json', '--commit', '--remote'])).toEqual({
      file: 'g.json',
      commit: true,
      remote: true,
    });
    expect(parseArgs(['--dry-run'])).toBeNull();
    expect(parseArgs(['--file', 'g.json'])).toBeNull();
    expect(parseArgs(['--file', 'g.json', '--dry-run', '--commit'])).toBeNull();
  });
});

describe('song genres from Deezer — proposals', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.mocked(fetchPaged).mockResolvedValue({
      rows: [
        row('a', 'Queen', 'Classic Rock'),
        row('b', 'Queen', null),
        row('c', 'Adele', null, 'Hello, it is me'),
        row('d', 'Eminem', null),
        row('e', 'Kult', 'Polski rock'),
      ],
      error: null,
    } as never);
    jest.mocked(songsToAsk).mockResolvedValue({
      songs: [{ id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }, { id: 'gone' }],
      remaining: 0,
    } as never);
  });

  it('proposes for songs without a category only, the catalog before Deezer', async () => {
    const file = { Queen: ['Rock'], Adele: ['Pop'], Eminem: ['Rap/Hip Hop'] };
    const { summary, suggestions } = await proposeAll({} as SupabaseClient, file);
    expect(summary).toEqual({ asked: 3, proposed: 2, sameArtist: 1, deezer: 1, confident: 2 });
    expect(suggestions).toEqual([
      expect.objectContaining({
        songId: 'b',
        field: 'category',
        value: 'Classic Rock',
        source: 'catalog:same-artist',
      }),
      expect.objectContaining({
        songId: 'c',
        value: 'Pop',
        confidence: 0.85,
        source: 'deezer:artist-genres',
      }),
    ]);
  });
});
