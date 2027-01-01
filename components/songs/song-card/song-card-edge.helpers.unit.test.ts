import { buildSongCard, type CardPart, type SongCard } from '@/lib/music-theory/song-card';
import type { CardPosition } from '@/lib/music-theory/song-card-clock';

import {
  BARS_PER_PAGE,
  chordLabel,
  formatClock,
  partNameKey,
  percentOf,
  shownBars,
} from './song-card.helpers';

function cardOf(bars: number): SongCard {
  return buildSongCard({
    sourceUrl: null,
    analysedOn: null,
    duration: bars * 2,
    grid: {
      bpm: 120,
      beats_per_bar: 4,
      beats_s: [],
      downbeats_s: Array.from({ length: bars }, (_, i) => i * 2),
    },
    key: null,
    chords: [],
    rhythm: [],
    capo: null,
    segments: null,
  });
}

const position = (bar: number, part = -1): CardPosition => ({ bar, slot: 0, half: 0, part });
const part = (over: Partial<CardPart>): CardPart => ({ ...({} as CardPart), ...over });

describe('formatClock edge cases', () => {
  it.each([
    [0, '0:00'],
    [0.999, '0:00'],
    [9, '0:09'],
    [59.999, '0:59'],
    [60, '1:00'],
    [61, '1:01'],
    [599, '9:59'],
    [3599, '59:59'],
    [3600, '60:00'],
    [36_000, '600:00'],
    [-0.001, '0:00'],
    [-500, '0:00'],
    [Number.NEGATIVE_INFINITY, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00'],
    [Number.NaN, '0:00'],
  ])('%p seconds is %s', (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });
});

describe('percentOf edge cases', () => {
  it.each([
    [0, 200, '0%'],
    [50, 200, '25%'],
    [200, 200, '100%'],
    [201, 200, '100%'],
    [-5, 200, '0%'],
    [Number.POSITIVE_INFINITY, 200, '100%'],
    [Number.NEGATIVE_INFINITY, 200, '0%'],
    [10, 0, '0%'],
    [10, -1, '0%'],
    [0, 0, '0%'],
    [Number.NaN, 100, '0%'],
    [10, Number.NaN, '0%'],
    [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, '0%'],
  ])('%p of %p seconds is %s', (seconds, duration, expected) => {
    expect(percentOf(seconds, duration)).toBe(expected);
  });
});

describe('chordLabel edge cases', () => {
  it.each([
    ['N', '–'],
    ['n', 'n'],
    ['N.C.', 'N.C.'],
    ['', ''],
    ['F#m7/C#', 'F#m7/C#'],
  ])('%p is shown as %p', (chord, expected) => {
    expect(chordLabel(chord)).toBe(expected);
  });
});

describe('partNameKey edge cases', () => {
  it('has no key for a part of an unknown kind, and still numbers it among its siblings', () => {
    expect(partNameKey(part({ kind: null, ofKind: 3, ordinal: 2 }))).toEqual({
      key: null,
      ordinal: 2,
    });
  });

  it('has no number for the only part of its kind', () => {
    expect(partNameKey(part({ kind: 'verse', ofKind: 1, ordinal: 1 })).ordinal).toBeNull();
  });

  it('numbers the first of two parts of a kind', () => {
    expect(partNameKey(part({ kind: 'chorus', ofKind: 2, ordinal: 1 })).ordinal).toBe(1);
  });

  it('has no number for a part that claims 0 siblings', () => {
    expect(partNameKey(part({ kind: 'verse', ofKind: 0, ordinal: 1 })).ordinal).toBeNull();
  });
});

describe('shownBars edge cases', () => {
  it('shows the bars of the current part', () => {
    const card = { ...cardOf(20), parts: [part({ firstBar: 4, bars: 8 })] };
    expect(shownBars(card, position(5, 0))).toEqual([4, 12]);
  });

  it('cuts a part that claims more bars than the card has', () => {
    const card = { ...cardOf(6), parts: [part({ firstBar: 4, bars: 8 })] };
    expect(shownBars(card, position(5, 0))).toEqual([4, 6]);
  });

  it('shows an empty range for a part that starts past the last bar', () => {
    const [from, to] = shownBars(
      { ...cardOf(6), parts: [part({ firstBar: 9, bars: 4 })] },
      position(0, 0)
    );
    expect(to).toBeLessThanOrEqual(from);
  });

  it.each([
    ['the first bar', 0, [0, BARS_PER_PAGE]],
    ['the last bar of the first page', BARS_PER_PAGE - 1, [0, BARS_PER_PAGE]],
    ['the first bar of the second page', BARS_PER_PAGE, [BARS_PER_PAGE, 2 * BARS_PER_PAGE]],
  ])('pages a card without parts at %s', (_name, bar, expected) => {
    expect(shownBars(cardOf(64), position(bar))).toEqual(expected);
  });

  it('cuts the last page at the number of bars', () => {
    expect(shownBars(cardOf(20), position(19))).toEqual([16, 20]);
  });

  it('shows 1 bar for a one-bar song and nothing for a song without bars', () => {
    expect(shownBars(cardOf(1), position(0))).toEqual([0, 1]);
    expect(shownBars(cardOf(0), position(0))).toEqual([0, 0]);
  });

  it('pages when the part index is out of range or -1', () => {
    const card = { ...cardOf(40), parts: [part({ firstBar: 0, bars: 2 })] };
    expect(shownBars(card, position(20, 5))).toEqual([16, 32]);
    expect(shownBars(card, position(20, -1))).toEqual([16, 32]);
  });
});
