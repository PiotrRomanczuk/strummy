/**
 * Chord map edge cases (#1153): ordering ties, known shapes outside the catalogue, empty input and purity. The
 * "next chord" ranking is advice shown to a student, so its tie-breaks must be deterministic.
 */

import { buildChordMap, MIN_TILE_SONGS, type ChordMapSong } from './chord-map';

const song = (id: string, shapes: string[], title = id): ChordMapSong => ({
  id,
  title,
  author: null,
  shapes,
});

describe('buildChordMap edges', () => {
  it('returns empty parts for an empty catalogue', () => {
    expect(buildChordMap([], new Set(['G']))).toEqual({ playable: [], next: [], tiles: [] });
  });

  it('treats a song without shapes as playable, whatever is known', () => {
    const map = buildChordMap([song('x', [])], new Set());
    expect(map.playable.map((s) => s.id)).toEqual(['x']);
    expect(map.next).toEqual([]);
  });

  it('ranks equal gains by shape name, so the advice is stable', () => {
    const songs = [song('1', ['G', 'F#']), song('2', ['G', 'Bm']), song('3', ['G', 'Am'])];
    const map = buildChordMap(songs, new Set(['G']));
    expect(map.next.map((n) => n.shape)).toEqual(['Am', 'Bm', 'F#']);
    expect(map.next.every((n) => n.songs.length === 1)).toBe(true);
  });

  it('sorts the songs one chord away by title', () => {
    const songs = [
      song('1', ['G', 'F#'], 'Zebra'),
      song('2', ['G', 'F#'], 'Apple'),
      song('3', ['G', 'F#'], 'Mango'),
    ];
    const [next] = buildChordMap(songs, new Set(['G'])).next;
    expect(next.shape).toBe('F#');
    expect(next.songs.map((s) => s.title)).toEqual(['Apple', 'Mango', 'Zebra']);
  });

  it('counts F# and F as two separate shapes', () => {
    const songs = [song('1', ['F', 'C']), song('2', ['F#', 'C'])];
    const map = buildChordMap(songs, new Set(['C']));
    expect(map.next.map((n) => n.shape).sort()).toEqual(['F', 'F#']);
    expect(map.playable).toEqual([]);
  });

  it('does not offer a known shape as the next one', () => {
    const songs = [song('1', ['G', 'D']), song('2', ['G', 'Em'])];
    const map = buildChordMap(songs, new Set(['G', 'D']));
    expect(map.next.map((n) => n.shape)).toEqual(['Em']);
    expect(map.playable.map((s) => s.id)).toEqual(['1']);
  });

  it('shows a known shape used by a single song, but hides an unknown one', () => {
    expect(MIN_TILE_SONGS).toBe(2);
    const map = buildChordMap([song('1', ['G', 'Dsus'])], new Set(['G']));
    expect(map.tiles.map((t) => t.shape)).toEqual(['G']);
  });

  it('gives a tile gain 0 to shapes that open nothing alone', () => {
    const songs = [song('1', ['A', 'B', 'C']), song('2', ['A', 'B', 'D'])];
    const tiles = buildChordMap(songs, new Set()).tiles;
    expect(tiles.find((t) => t.shape === 'A')).toMatchObject({
      songCount: 2,
      gain: 0,
      isKnown: false,
    });
  });

  it('ignores known shapes that no song uses', () => {
    const map = buildChordMap([song('1', ['G'])], new Set(['G', 'Gdim']));
    expect(map.playable).toHaveLength(1);
    expect(map.tiles.map((t) => t.shape)).toEqual(['G']);
  });

  it('does not change its input', () => {
    const songs = [song('2', ['G', 'D'], 'b'), song('1', ['G'], 'a')];
    const snapshot = JSON.stringify(songs);
    const known = new Set(['G']);
    buildChordMap(songs, known);
    expect(JSON.stringify(songs)).toBe(snapshot);
    expect([...known]).toEqual(['G']);
  });

  it('recomputes the map when one more shape is known ("what if I knew F")', () => {
    const songs = [song('1', ['C', 'F']), song('2', ['C', 'F', 'G']), song('3', ['C', 'G'])];
    const before = buildChordMap(songs, new Set(['C']));
    expect(before.next[0].shape).toBe('F');
    const after = buildChordMap(songs, new Set(['C', 'F']));
    expect(after.playable.map((s) => s.id)).toEqual(['1']);
    expect(after.next.map((n) => n.shape)).toEqual(['G']);
    expect(after.next[0].songs.map((s) => s.id)).toEqual(['2', '3']);
  });
});
