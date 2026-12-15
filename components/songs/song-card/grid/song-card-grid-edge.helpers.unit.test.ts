import { buildSongCard, type SongCard } from '@/lib/music-theory/song-card';
import type { StrumMark } from '@/lib/music-theory/song-card-clock';
import type { BassNote } from '@/schemas/SongSegmentsSchema';

import {
  bassCells,
  chordCells,
  COUNT,
  countCells,
  coversSlot,
  describeCells,
  hitCells,
  strumCells,
  type GridCell,
} from './song-card-grid.helpers';

function cardOf(chords: [string, string][]): SongCard {
  return buildSongCard({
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
}

const note = (slot: number, sixteenths: number, name: string): BassNote => ({
  slot,
  sixteenths,
  note: name,
  degree: '1',
});

const texts = (cells: GridCell[]) =>
  cells.flatMap((c) => (c.tone === 'empty' ? [] : [[c.slot, c.text]]));

describe('countCells edge cases', () => {
  it('always has 16 cells, one per sixteenth, each of span 1', () => {
    const cells = countCells();
    expect(cells).toHaveLength(16);
    expect(cells.map((c) => c.slot)).toEqual([...Array(16).keys()]);
    expect(cells.every((c) => c.span === 1 && c.tone === 'count')).toBe(true);
    expect(COUNT).toHaveLength(16);
  });
});

describe('chordCells edge cases', () => {
  const card = cardOf([
    ['C', 'C'],
    ['G', 'Am'],
    ['N', 'C'],
    ['C', 'N'],
    ['N', 'N'],
  ]);

  it.each([
    ['one chord for the whole bar', 0, [[0, 'C']]],
    [
      'a change in the middle',
      1,
      [
        [0, 'G'],
        [8, 'Am'],
      ],
    ],
    ['no chord in the first half, a chord in the second', 2, [[8, 'C']]],
    ['a chord in the first half, then no chord', 3, [[0, 'C']]],
    ['no chord at all', 4, []],
  ])('%s', (_name, bar, expected) => {
    const cells = chordCells(card, bar);
    expect(cells).toHaveLength(16);
    expect(texts(cells)).toEqual(expected);
  });

  it.each([-1, 5, 1e6])('is all empty for bar %i, which does not exist', (bar) => {
    expect(texts(chordCells(card, bar))).toEqual([]);
  });

  it('lets an edit replace both halves and a "no chord" edit does not hide the chord', () => {
    expect(texts(chordCells(card, 1, { 1: 'Dm' }))).toEqual([[0, 'Dm']]);
    expect(texts(chordCells(card, 4, { 4: 'N' }))).toEqual([]);
  });

  it('does not mutate the edits', () => {
    const edits = Object.freeze({ 0: 'E' });
    expect(texts(chordCells(card, 0, edits))).toEqual([[0, 'E']]);
  });
});

describe('strumCells edge cases', () => {
  it('leaves the rest empty when there are fewer than 16 marks', () => {
    const cells = strumCells(['down', 'up'], 'X.');
    expect(cells).toHaveLength(16);
    expect(cells.slice(2).every((c) => c.tone === 'empty')).toBe(true);
  });

  it('ignores marks past the 16th', () => {
    const marks: StrumMark[] = Array(40).fill('down');
    expect(strumCells(marks, '')).toHaveLength(16);
  });

  it('is all empty for no marks', () => {
    expect(strumCells([], 'X'.repeat(16)).every((c) => c.tone === 'empty')).toBe(true);
  });

  it('marks a hit weak only where the recording pattern has "x", and not past a short pattern', () => {
    const marks: StrumMark[] = ['down', 'up', 'mute', 'down'];
    const cells = strumCells(marks, 'Xx');
    expect(cells.map((c) => c.isWeak)).toEqual([
      false,
      true,
      false,
      false,
      ...Array(12).fill(false),
    ]);
  });

  it('writes the arrow or cross of each mark', () => {
    expect(
      strumCells(['down', 'up', 'mute'], '')
        .slice(0, 3)
        .map((c) => c.text)
    ).toEqual(['↓', '↑', '×']);
  });

  it('skips rests in the middle', () => {
    expect(
      strumCells(['down', null, 'up'], '')
        .map((c) => c.tone)
        .slice(0, 3)
    ).toEqual(['down', 'empty', 'up']);
  });
});

describe('hitCells edge cases', () => {
  it('is all empty for an empty pattern and for unknown marks', () => {
    expect(hitCells('').every((c) => c.tone === 'empty')).toBe(true);
    expect(hitCells('?-ą😀').every((c) => c.tone === 'empty')).toBe(true);
  });

  it('ignores marks past the 16th', () => {
    expect(hitCells('X'.repeat(30))).toHaveLength(16);
  });

  it('is case sensitive: X a hit, x a ghost', () => {
    expect(
      hitCells('Xx')
        .slice(0, 2)
        .map((c) => c.tone)
    ).toEqual(['hit', 'ghost']);
  });
});

describe('bassCells edge cases', () => {
  const total = (cells: GridCell[]) => cells.reduce((sum, c) => sum + c.span, 0);

  it('covers the whole bar with empty cells for no notes', () => {
    const cells = bassCells([]);
    expect(total(cells)).toBe(16);
    expect(cells.every((c) => c.tone === 'empty')).toBe(true);
  });

  it.each([
    ['E2', 'E'],
    ['F#3', 'F#'],
    ['Bb-1', 'Bb'],
    ['A10', 'A'],
    ['E', 'E'],
    ['', ''],
    ['Żółć4', 'Żółć'],
  ])('writes the name %p as %p', (name, expected) => {
    expect(bassCells([note(0, 4, name)])[0].text).toBe(expected);
  });

  it('places cells at the running sixteenth, with the right span, and the total stays 16', () => {
    const cells = bassCells([note(2, 3, 'E2'), note(8, 99, 'A2')]);
    const notes = cells.filter((c) => c.tone === 'note');
    expect(notes.map((c) => [c.slot, c.span])).toEqual([
      [2, 3],
      [8, 8],
    ]);
    expect(total(cells)).toBe(16);
    let slot = 0;
    for (const cell of cells) {
      expect(cell.slot).toBe(slot);
      slot += cell.span;
    }
  });

  it('cuts a note at the next note', () => {
    expect(bassCells([note(0, 10, 'E2'), note(4, 2, 'G2')])[0].span).toBe(4);
  });
});

describe('coversSlot edge cases', () => {
  const cell: GridCell = { slot: 4, span: 3, tone: 'note', text: 'E' };

  it.each([
    [3, false],
    [4, true],
    [6, true],
    [7, false],
    [-1, false],
    [16, false],
    [Number.NaN, false],
  ])('slot %p is covered: %s', (slot, expected) => {
    expect(coversSlot(cell, slot)).toBe(expected);
  });

  it('covers nothing with a span of 0', () => {
    expect(coversSlot({ ...cell, span: 0 }, 4)).toBe(false);
  });
});

describe('describeCells edge cases', () => {
  it('is empty for no cells and for only empty cells', () => {
    expect(describeCells([])).toBe('');
    expect(describeCells(chordCells(cardOf([['N', 'N']]), 0))).toBe('');
  });

  it('numbers the sixteenths from 1 and joins non-empty cells', () => {
    expect(describeCells(chordCells(cardOf([['G', 'C']]), 0))).toBe('1: G, 9: C');
  });

  it('describes a chord with Polish letters and a slash bass as written', () => {
    const cells: GridCell[] = [{ slot: 0, span: 1, tone: 'chord', text: 'Gm/Bb' }];
    expect(describeCells(cells)).toBe('1: Gm/Bb');
  });
});
