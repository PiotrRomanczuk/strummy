/**
 * The songs table of the repertoire statistics (SNG-13): filtering, sorting (empty values last), the page limit
 * and the facets. Statistics a teacher reads must not silently drop or reorder songs.
 */

import { makeSong } from './repertoire-song.fixture';
import { facetOf, songTableOf, type SongTableQuery } from './songs-table';

const query = (overrides: Partial<SongTableQuery> = {}): SongTableQuery => ({
  q: '',
  category: null,
  level: null,
  hasMismatches: false,
  sort: 'title',
  isAscending: true,
  limit: 50,
  ...overrides,
});

const songs = () => [
  makeSong('a', {
    song: {
      title: 'Zombie',
      author: 'Cranberries',
      category: 'Rock',
      level: 'intermediate',
      tempo: 84,
    },
    students: 2,
  }),
  makeSong('b', {
    song: { title: 'Ąkacja', author: null, category: 'Pop', level: 'beginner', tempo: 120 },
    students: 5,
  }),
  makeSong('c', {
    song: {
      title: 'Hallelujah',
      author: 'Cohen',
      category: 'Rock',
      level: 'beginner',
      tempo: null,
    },
    analysis: null,
    students: 0,
  }),
];

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe('songTableOf', () => {
  it('returns every song with the total when nothing filters', () => {
    const table = songTableOf(songs(), query());
    expect(table.total).toBe(3);
    expect(table.rows).toHaveLength(3);
  });

  it('searches title and author, ignoring case and Polish letters case', () => {
    expect(ids(songTableOf(songs(), query({ q: 'zomb' })).rows)).toEqual(['a']);
    expect(ids(songTableOf(songs(), query({ q: '  COHEN ' })).rows)).toEqual(['c']);
    expect(ids(songTableOf(songs(), query({ q: 'ĄKAC' })).rows)).toEqual(['b']);
    expect(songTableOf(songs(), query({ q: 'nothing' }))).toEqual({ total: 0, rows: [] });
  });

  it('does not fail on a song without an author', () => {
    expect(() => songTableOf(songs(), query({ q: 'x' }))).not.toThrow();
  });

  it('combines category and level filters', () => {
    expect(ids(songTableOf(songs(), query({ category: 'Rock' })).rows).sort()).toEqual(['a', 'c']);
    expect(ids(songTableOf(songs(), query({ category: 'Rock', level: 'beginner' })).rows)).toEqual([
      'c',
    ]);
  });

  it('keeps only songs with a disagreement when asked, and never one without a measurement', () => {
    const set = [
      makeSong('ok'),
      makeSong('bad', { analysis: { bpm: 140 } }),
      makeSong('none', { analysis: null }),
    ];
    const table = songTableOf(set, query({ hasMismatches: true }));
    expect(ids(table.rows)).toEqual(['bad']);
    expect(table.total).toBe(1);
  });

  it('sorts by title in both directions', () => {
    expect(ids(songTableOf(songs(), query({ sort: 'title' })).rows)).toEqual(['b', 'c', 'a']);
    expect(ids(songTableOf(songs(), query({ sort: 'title', isAscending: false })).rows)).toEqual([
      'a',
      'c',
      'b',
    ]);
  });

  it('sorts numbers as numbers (students 10 is above 9)', () => {
    const set = [
      makeSong('nine', { students: 9 }),
      makeSong('ten', { song: { title: 'Ten' }, students: 10 }),
      makeSong('two', { song: { title: 'Two' }, students: 2 }),
    ];
    expect(ids(songTableOf(set, query({ sort: 'students', isAscending: false })).rows)).toEqual([
      'ten',
      'nine',
      'two',
    ]);
  });

  it('sorts by the measured tempo, falling back to the entered one', () => {
    const set = [
      makeSong('measured', { song: { title: 'M', tempo: 60 }, analysis: { bpm: 150 } }),
      makeSong('entered', { song: { title: 'E', tempo: 100 }, analysis: null }),
    ];
    expect(ids(songTableOf(set, query({ sort: 'tempo' })).rows)).toEqual(['entered', 'measured']);
  });

  it('puts an empty value last whichever way the column is sorted', () => {
    const set = [
      makeSong('none', { song: { title: 'A', tempo: null }, analysis: null }),
      makeSong('slow', { song: { title: 'B', tempo: 60 }, analysis: null }),
      makeSong('fast', { song: { title: 'C', tempo: 160 }, analysis: null }),
    ];
    expect(ids(songTableOf(set, query({ sort: 'tempo', isAscending: true })).rows)).toEqual([
      'slow',
      'fast',
      'none',
    ]);
    expect(ids(songTableOf(set, query({ sort: 'tempo', isAscending: false })).rows)).toEqual([
      'fast',
      'slow',
      'none',
    ]);
  });

  it('breaks ties by title, so a page is stable', () => {
    const set = [
      makeSong('2', { song: { title: 'Beta' }, students: 1 }),
      makeSong('1', { song: { title: 'Alpha' }, students: 1 }),
    ];
    expect(ids(songTableOf(set, query({ sort: 'students' })).rows)).toEqual(['1', '2']);
  });

  it('cuts the page at the limit but reports the full total', () => {
    const table = songTableOf(songs(), query({ limit: 2 }));
    expect(table.rows).toHaveLength(2);
    expect(table.total).toBe(3);
  });

  it('does not reorder the input', () => {
    const input = songs();
    const before = ids(input);
    songTableOf(input, query({ sort: 'students', isAscending: false }));
    expect(ids(input)).toEqual(before);
  });
});

describe('facetOf', () => {
  it('counts values, most common first, skipping empty ones', () => {
    const set = [
      ...songs(),
      makeSong('d', { song: { category: null } }),
      makeSong('e', { song: { category: '' } }),
    ];
    expect(facetOf(set, (song) => song.category)).toEqual([
      { value: 'Rock', count: 2 },
      { value: 'Pop', count: 1 },
    ]);
  });

  it('is empty for no songs', () => {
    expect(facetOf([], (song) => song.level)).toEqual([]);
  });
});
