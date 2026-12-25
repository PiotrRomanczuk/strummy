import type { SongPart } from '@/schemas/SongSegmentsSchema';
import type { CardGrid } from '@/schemas/SongCardSchema';

import { buildSongCard, cardBars, cardParts, youtubeId, type SongCardInput } from './song-card';

const grid = (downbeats: number[] | undefined, over: Partial<CardGrid> = {}): CardGrid => ({
  bpm: 120,
  beats_per_bar: 4,
  beats_s: [],
  downbeats_s: downbeats,
  ...over,
});

const part = (over: Partial<SongPart> & Pick<SongPart, 'n'>): SongPart => ({
  label: 'A',
  name: null,
  repeat_of: null,
  first_bar: 1,
  bars: 4,
  start_s: 0,
  end_s: 8,
  bpm: 120,
  vocals: null,
  chords: [],
  roman: [],
  loop: [],
  drums: null,
  levels: {},
  bass: null,
  ...over,
});

const input = (over: Partial<SongCardInput> = {}): SongCardInput => ({
  sourceUrl: null,
  analysedOn: null,
  duration: 10,
  grid: grid([0, 2, 4]),
  key: null,
  chords: [],
  rhythm: [],
  capo: null,
  segments: null,
  ...over,
});

describe('youtubeId edge cases', () => {
  it.each([
    ['empty string', ''],
    ['whitespace only', '   '],
    ['an id one character short', 'https://youtu.be/bO28lB1uwp'],
    ['a watch link without a video', 'https://www.youtube.com/watch'],
    ['characters outside the id alphabet', 'https://youtu.be/bO28lB1u!p4'],
  ])('is null for %s', (_name, url) => {
    expect(youtubeId(url)).toBeNull();
  });

  it('reads ids with dash and underscore', () => {
    expect(youtubeId('https://youtu.be/a_b-c_d-e_f')).toBe('a_b-c_d-e_f');
  });

  it('finds the id when v= is not the first query parameter', () => {
    expect(youtubeId('https://www.youtube.com/watch?feature=share&v=bO28lB1uwp4&t=9')).toBe(
      'bO28lB1uwp4'
    );
  });

  it('stays fast and null on a 10 000 character string without an id', () => {
    expect(youtubeId('https://example.com/' + 'a'.repeat(10_000))).toBeNull();
  });
});

describe('cardBars edge cases', () => {
  it('has no bars without downbeats and beats', () => {
    expect(cardBars(grid(undefined), [], 10)).toEqual([]);
  });

  it('falls back to the beats when downbeats is an empty list', () => {
    const bars = cardBars(grid([], { beats_s: [1, 2, 3, 4, 5], beats_per_bar: 2 }), [], 8);
    expect(bars.map((b) => b.start)).toEqual([1, 3, 5]);
  });

  it('makes one bar of a one-bar song lasting to the end of the recording', () => {
    expect(cardBars(grid([0.5]), [{ bar: 1, chord: 'G' }], 4)).toEqual([
      { start: 0.5, end: 4, halves: ['G', 'G'] },
    ]);
  });

  it('handles a 500-bar song: last bar ends at the duration, chords hit the right bars', () => {
    const starts = Array.from({ length: 500 }, (_, i) => i * 2);
    const bars = cardBars(
      grid(starts),
      [
        { bar: 500, chord: 'Em' },
        { bar: 1, chord: 'C' },
      ],
      1000
    );
    expect(bars).toHaveLength(500);
    expect(bars[499]).toEqual({ start: 998, end: 1000, halves: ['Em', 'Em'] });
    expect(bars[0].halves).toEqual(['C', 'C']);
    expect(bars[250].halves).toEqual(['N', 'N']);
  });

  it('uses the single half for both halves and the bar chord when halves is empty', () => {
    const bars = cardBars(
      grid([0, 2]),
      [
        { bar: 1, chord: 'C', halves: ['G'] },
        { bar: 2, chord: 'D', halves: [] },
      ],
      4
    );
    expect(bars[0].halves).toEqual(['G', 'G']);
    expect(bars[1].halves).toEqual(['D', 'D']);
  });

  it.each([0, -1, 4, 99])('ignores a chord for bar number %i outside the grid', (bar) => {
    const bars = cardBars(grid([0, 2, 4]), [{ bar, chord: 'F' }], 6);
    expect(bars).toHaveLength(3);
    expect(bars.every((b) => b.halves[0] === 'N' && b.halves[1] === 'N')).toBe(true);
  });

  it('lets the last of two entries for the same bar win', () => {
    const bars = cardBars(
      grid([0]),
      [
        { bar: 1, chord: 'A' },
        { bar: 1, chord: 'B' },
      ],
      2
    );
    expect(bars[0].halves).toEqual(['B', 'B']);
  });

  it('gives the same bars whatever order the chords come in', () => {
    const a = [
      { bar: 1, chord: 'C' },
      { bar: 2, chord: 'G' },
      { bar: 3, chord: 'Am' },
    ];
    expect(cardBars(grid([0, 2, 4]), [...a].reverse(), 6)).toEqual(cardBars(grid([0, 2, 4]), a, 6));
  });

  it('does not mutate its input', () => {
    const g = Object.freeze(grid(Object.freeze([0, 2]) as number[]));
    const chords = Object.freeze([Object.freeze({ bar: 1, chord: 'C' })]) as never;
    expect(() => cardBars(g, chords, 4)).not.toThrow();
  });
});

describe('cardParts edge cases', () => {
  it('is empty for no parts', () => {
    expect(cardParts([], [])).toEqual([]);
  });

  it('counts the ordinal per kind, interleaved with other kinds', () => {
    const parts = [
      part({ n: 1, name: 'verse' }),
      part({ n: 2, name: 'chorus' }),
      part({ n: 3, name: 'verse' }),
      part({ n: 4, name: 'verse' }),
    ];
    expect(cardParts(parts, []).map((p) => [p.ordinal, p.ofKind])).toEqual([
      [1, 3],
      [1, 1],
      [2, 3],
      [3, 3],
    ]);
  });

  it('counts unnamed parts by their letter and gives them no kind', () => {
    const out = cardParts(
      [part({ n: 1, label: 'B' }), part({ n: 2, label: 'A' }), part({ n: 3, label: 'B' })],
      []
    );
    expect(out.map((p) => [p.kind, p.ordinal, p.ofKind])).toEqual([
      [null, 1, 2],
      [null, 1, 1],
      [null, 2, 2],
    ]);
  });

  it('starts the first part at 0 whatever it says, keeps the others', () => {
    const out = cardParts([part({ n: 1, start_s: 3.5 }), part({ n: 2, start_s: 8 })], []);
    expect(out.map((p) => p.start)).toEqual([0, 8]);
  });

  it('turns first_bar into a 0-based index', () => {
    expect(
      cardParts([part({ n: 1, first_bar: 1 }), part({ n: 2, first_bar: 5 })], []).map(
        (p) => p.firstBar
      )
    ).toEqual([0, 4]);
  });

  it('gives null bass for a missing, short or null bass list', () => {
    const bar = [[{ slot: 0, sixteenths: 4, note: 'E2', degree: '1' }]];
    const out = cardParts([part({ n: 1 }), part({ n: 2 }), part({ n: 3 })], [bar, null]);
    expect(out.map((p) => p.bass)).toEqual([bar, null, null]);
  });

  it('groups by kind and loop: same kind on another loop is another group', () => {
    const out = cardParts(
      [
        part({ n: 1, name: 'verse', loop: ['I', 'V'] }),
        part({ n: 2, name: 'verse', loop: ['I', 'V'] }),
        part({ n: 3, name: 'verse', loop: ['vi'] }),
        part({ n: 4, name: 'verse', loop: [] }),
      ],
      []
    );
    expect(out.map((p) => p.group)).toEqual(['verse:I-V', 'verse:I-V', 'verse:vi', 'verse:']);
  });

  it('keeps a name that is not a known kind as a counted name but no kind', () => {
    const out = cardParts(
      [part({ n: 1, name: 'pre-chorus' }), part({ n: 2, name: 'pre-chorus' })],
      []
    );
    expect(out.map((p) => [p.kind, p.ordinal, p.ofKind])).toEqual([
      [null, 1, 2],
      [null, 2, 2],
    ]);
  });
});

describe('buildSongCard edge cases', () => {
  it('takes the duration from the last beat when the analysis has none, else 0', () => {
    expect(
      buildSongCard(input({ duration: null, grid: grid([0], { beats_s: [1, 9.5] }) })).duration
    ).toBe(9.5);
    expect(buildSongCard(input({ duration: null, grid: grid([0]) })).duration).toBe(0);
  });

  it('keeps a duration of 0 instead of falling back', () => {
    expect(buildSongCard(input({ duration: 0, grid: grid([0], { beats_s: [3] }) })).duration).toBe(
      0
    );
  });

  it.each([
    ['minor', true],
    ['Minor', true],
    ['MINOR', true],
    ['major', false],
    ['', false],
    ['dorian', false],
  ])('reads scale "%s" as isMinor=%s', (scale, isMinor) => {
    expect(buildSongCard(input({ key: { tonic: 'F#', scale } })).key).toEqual({
      tonic: 'F#',
      isMinor,
    });
  });

  it('has no key when the analysis has none', () => {
    expect(buildSongCard(input()).key).toBeNull();
  });

  it.each([
    ['15 marks', 'X.X.X.X.X.X.X.X', null],
    ['17 marks', 'X.X.X.X.X.X.X.X..', null],
    ['16 marks', 'X.X.X.X.X.X.X.X.', 'X.X.X.X.X.X.X.X.'],
    ['empty', '', null],
  ])('strum with %s', (_name, pattern, expected) => {
    expect(buildSongCard(input({ rhythm: [{ track: 'Gitara', pattern }] })).strum).toBe(expected);
  });

  it('matches the guitar track by exact name and takes the first one', () => {
    const lower = buildSongCard(
      input({ rhythm: [{ track: 'gitara', pattern: 'X.X.X.X.X.X.X.X.' }] })
    );
    expect(lower.strum).toBeNull();
    const two = buildSongCard(
      input({
        rhythm: [
          { track: 'Gitara', pattern: 'x...x...x...x...' },
          { track: 'Gitara', pattern: 'X.X.X.X.X.X.X.X.' },
        ],
      })
    );
    expect(two.strum).toBe('x...x...x...x...');
  });

  it.each([
    [-1, null],
    [0, null],
    [1, 1],
    [11, 11],
    [12, 12],
    [13, 13],
  ])('capo on fret %i gives %s', (fret, expected) => {
    const card = buildSongCard(input({ capo: { fret, shapes: {} } }));
    expect(card.capo?.fret ?? null).toBe(expected);
  });

  it.each([
    ['2026-11-22T10:00:00+00:00', '2026-11-22'],
    ['2026', '2026'],
    [null, null],
  ])('analysedOn %s becomes %s', (analysedOn, expected) => {
    expect(buildSongCard(input({ analysedOn })).analysedOn).toBe(expected);
  });

  it('has no parts when the segments list is empty', () => {
    expect(buildSongCard(input({ segments: { parts: [], bassBars: [] } })).parts).toEqual([]);
  });

  it('does not mutate the parts it was given', () => {
    const parts = [part({ n: 1, name: 'verse', roman: ['bVII', 'IV'], loop: ['bVII'] })];
    const before = JSON.stringify(parts);
    buildSongCard(
      input({ key: { tonic: 'A', scale: 'minor' }, segments: { parts, bassBars: [] } })
    );
    expect(JSON.stringify(parts)).toBe(before);
  });
});
