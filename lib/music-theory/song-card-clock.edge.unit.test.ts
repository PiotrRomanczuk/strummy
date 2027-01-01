import { buildSongCard, type SongCard } from './song-card';
import {
  cardPosition,
  chordAt,
  chordsOfBars,
  nextChord,
  strumFromRule,
  SLOTS_PER_BAR,
} from './song-card-clock';

/** Four bars of two seconds, 0–8 s, no parts. `chords[i]` is the [first, second] half of bar i + 1. */
function makeCard(chords: [string, string][], over: Partial<SongCard> = {}): SongCard {
  const card = buildSongCard({
    sourceUrl: null,
    analysedOn: null,
    duration: chords.length * 2,
    grid: { bpm: 120, beats_per_bar: 4, beats_s: [], downbeats_s: chords.map((_, i) => i * 2) },
    key: null,
    chords: chords.map((halves, i) => ({ bar: i + 1, chord: halves[0], halves })),
    rhythm: [],
    capo: null,
    segments: null,
  });
  return { ...card, ...over };
}

const FOUR = makeCard([
  ['C', 'C'],
  ['G', 'Am'],
  ['N', 'N'],
  ['F', 'F'],
]);

describe('cardPosition edge cases', () => {
  it.each([
    ['exactly on a downbeat', 2, { bar: 1, slot: 0, half: 0 }],
    ['just before the next downbeat', 3.999, { bar: 1, slot: 15, half: 1 }],
    ['exactly at the middle of a bar', 1, { bar: 0, slot: 8, half: 1 }],
    ['one sixteenth before the middle', 0.99, { bar: 0, slot: 7, half: 0 }],
    ['exactly at the end of the recording', 8, { bar: 3, slot: 15, half: 1 }],
    ['past the end of the recording', 500, { bar: 3, slot: 15, half: 1 }],
    ['at time 0', 0, { bar: 0, slot: 0, half: 0 }],
  ])('%s', (_name, t, expected) => {
    expect(cardPosition(FOUR, t)).toMatchObject(expected);
  });

  it.each([-0.001, -1, -1e9, Number.NEGATIVE_INFINITY])(
    'puts negative time %p before the first downbeat of bar 0',
    (t) => {
      expect(cardPosition(FOUR, t)).toEqual({ bar: 0, slot: -1, half: 0, part: -1 });
    }
  );

  it('stays on the last bar for an infinite time', () => {
    expect(cardPosition(FOUR, Number.POSITIVE_INFINITY)).toMatchObject({ bar: 3, slot: 15 });
  });

  it('answers a card without bars with bar 0 and no sixteenth', () => {
    expect(cardPosition(makeCard([]), 5)).toEqual({ bar: 0, slot: -1, half: 0, part: -1 });
  });

  it('does not move a position backwards when the clock jumps backwards, it only reads the time', () => {
    const forward = cardPosition(FOUR, 5);
    expect(cardPosition(FOUR, 1)).not.toEqual(forward);
    expect(cardPosition(FOUR, 5)).toEqual(forward);
  });

  it('is monotonic in time: bar and slot never go back when time grows', () => {
    let last = -1;
    for (let t = -1; t <= 9; t += 0.05) {
      const p = cardPosition(FOUR, t);
      const absolute = p.bar * SLOTS_PER_BAR + Math.max(0, p.slot);
      expect(absolute).toBeGreaterThanOrEqual(last);
      last = absolute;
    }
  });

  it('uses the part that started last, also exactly on its start', () => {
    const base = FOUR.parts;
    expect(base).toEqual([]);
    const parts = [0, 2, 6].map((start, n) => ({
      ...({} as SongCard['parts'][number]),
      n,
      start,
    }));
    const card = { ...FOUR, parts } as SongCard;
    expect(cardPosition(card, 1.999).part).toBe(0);
    expect(cardPosition(card, 2).part).toBe(1);
    expect(cardPosition(card, 7).part).toBe(2);
    expect(cardPosition(card, -3).part).toBe(0);
  });
});

describe('chordAt edge cases', () => {
  it.each([
    ['a bar below 0', -1],
    ['a bar past the end', 4],
    ['a huge bar', 1e9],
  ])('is "N" for %s', (_name, bar) => {
    expect(chordAt(FOUR, bar, 0)).toBe('N');
    expect(chordAt(FOUR, bar, 1)).toBe('N');
  });

  it('reads both halves of a bar that changes mid-bar', () => {
    expect(chordAt(FOUR, 1, 0)).toBe('G');
    expect(chordAt(FOUR, 1, 1)).toBe('Am');
  });

  it('lets an edit win for the whole bar, also over a "no chord" bar', () => {
    expect(chordAt(FOUR, 2, 0, { 2: 'Dm' })).toBe('Dm');
    expect(chordAt(FOUR, 2, 1, { 2: 'Dm' })).toBe('Dm');
  });

  it('does not let an empty-string edit fall through to the analysis', () => {
    expect(chordAt(FOUR, 0, 0, { 0: '' })).toBe('');
  });

  it('ignores an edit for another bar', () => {
    expect(chordAt(FOUR, 0, 0, { 1: 'Dm' })).toBe('C');
  });
});

describe('nextChord edge cases', () => {
  it('is null on a song of one chord', () => {
    expect(nextChord(makeCard([['C', 'C']]), 0, 0)).toBeNull();
  });

  it('is null at the last half of the last bar', () => {
    expect(nextChord(FOUR, 3, 1)).toBeNull();
  });

  it('finds the change in the second half of the same bar with 0 bars away', () => {
    expect(nextChord(FOUR, 1, 0)).toEqual({ chord: 'Am', inBars: 0 });
  });

  it('skips "no chord" bars and counts the distance past them', () => {
    expect(nextChord(FOUR, 1, 1)).toEqual({ chord: 'F', inBars: 2 });
  });

  it('is null for a bar past the end', () => {
    expect(nextChord(FOUR, 10, 0)).toBeNull();
  });

  it('is null when all that follows is no chord', () => {
    expect(
      nextChord(
        makeCard([
          ['C', 'C'],
          ['N', 'N'],
          ['N', 'N'],
        ]),
        0,
        0
      )
    ).toBeNull();
  });

  it('treats a bar edited to the same chord as no change', () => {
    expect(nextChord(FOUR, 0, 0, { 1: 'C', 3: 'C' })).toBeNull();
  });

  it('starts from "no chord" and still finds the next real one', () => {
    expect(nextChord(FOUR, 2, 0)).toEqual({ chord: 'F', inBars: 1 });
  });
});

describe('chordsOfBars edge cases', () => {
  it.each([
    ['an empty range', 2, 2, []],
    ['a reversed range', 3, 1, []],
    ['a range past the end', 4, 9, []],
    ['a range starting below 0', -3, 1, ['C']],
    ['all four bars, in order of first use, without no chord', 0, 4, ['C', 'G', 'Am', 'F']],
  ])('%s', (_name, from, to, expected) => {
    expect(chordsOfBars(FOUR, from, to)).toEqual(expected);
  });

  it('lists a repeated chord once', () => {
    const card = makeCard([
      ['C', 'G'],
      ['G', 'C'],
      ['C', 'C'],
    ]);
    expect(chordsOfBars(card, 0, 3)).toEqual(['C', 'G']);
  });

  it('uses the edits for the listed chords', () => {
    expect(chordsOfBars(FOUR, 0, 2, { 0: 'E', 1: 'E' })).toEqual(['E']);
  });
});

describe('strumFromRule edge cases', () => {
  it('is empty for an empty pattern', () => {
    expect(strumFromRule('')).toEqual([]);
  });

  it('keeps the length of a pattern that is not 16 marks', () => {
    expect(strumFromRule('X.x')).toEqual(['down', null, 'down']);
    expect(strumFromRule('X'.repeat(40))).toHaveLength(40);
  });

  it('treats any character but "." as a hit, so unknown marks strum too', () => {
    expect(strumFromRule('?-')).toEqual(['down', 'up']);
  });

  it('counts emoji and Polish letters by character, not by byte', () => {
    expect(strumFromRule('ąę.')).toEqual(['down', 'up', null]);
  });
});

describe('a recording shorter than the last downbeat', () => {
  const card = buildSongCard({
    sourceUrl: null,
    analysedOn: null,
    duration: 3,
    grid: { bpm: 120, beats_per_bar: 4, beats_s: [], downbeats_s: [0, 2, 4] },
    key: null,
    chords: [],
    rhythm: [],
    capo: null,
    segments: null,
  });

  it('does not end a bar before it starts', () => {
    expect(card.bars.map((bar) => [bar.start, bar.end])).toEqual([
      [0, 2],
      [2, 4],
      [4, 4],
    ]);
  });

  it.each([4, 4.5])('gives slot 0 of the empty last bar at %p s', (t) => {
    expect(cardPosition(card, t)).toEqual({ bar: 2, slot: 0, half: 0, part: -1 });
  });
});
