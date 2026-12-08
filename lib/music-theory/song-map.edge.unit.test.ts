import type { BassNote, SongPart } from '@/schemas/SongSegmentsSchema';

import {
  partColours,
  partKind,
  partLoop,
  partRuns,
  patternCells,
  riffCells,
  splitKey,
  withTonicNumerals,
  PART_KINDS,
} from './song-map';

const note = (slot: number, sixteenths: number, name = 'E2'): BassNote => ({
  slot,
  sixteenths,
  note: name,
  degree: '1',
});

describe('partKind edge cases', () => {
  it.each(['', ' verse', 'Verse', 'VERSE', 'pre-chorus', 'refren', 'zwrotka', '😀'])(
    'knows nothing about %p',
    (name) => {
      expect(partKind(name)).toBeNull();
    }
  );

  it('knows null and every listed kind', () => {
    expect(partKind(null)).toBeNull();
    expect(PART_KINDS.map(partKind)).toEqual([...PART_KINDS]);
  });
});

describe('partColours edge cases', () => {
  it('is empty for no parts', () => {
    expect(partColours([], 6)).toEqual([]);
  });

  it('puts every part on slot 0 when there is only one slot', () => {
    const parts = [
      { name: 'verse', label: 'A' },
      { name: 'chorus', label: 'B' },
      { name: null, label: 'C' },
    ];
    expect(partColours(parts, 1)).toEqual([0, 0, 0]);
  });

  it('wraps lettered parts around when there are more letters than slots', () => {
    const parts = ['A', 'B', 'C', 'D', 'A'].map((label) => ({ name: null, label }));
    expect(partColours(parts, 3)).toEqual([0, 1, 2, 0, 0]);
  });

  it('gives a named part the same colour whatever its letter, and an unknown name the letter colour', () => {
    const out = partColours(
      [
        { name: 'verse', label: 'A' },
        { name: 'verse', label: 'Z' },
        { name: 'pre-chorus', label: 'Q' },
      ],
      8
    );
    expect(out[0]).toBe(out[1]);
    expect(out[2]).toBe(0);
  });

  it('keeps the colour of a lettered part when named parts come between', () => {
    const a = partColours(
      [
        { name: null, label: 'X' },
        { name: null, label: 'Y' },
      ],
      8
    );
    const b = partColours(
      [
        { name: null, label: 'X' },
        { name: 'bridge', label: 'B' },
        { name: null, label: 'Y' },
      ],
      8
    );
    expect(b[0]).toBe(a[0]);
    expect(b[2]).toBe(a[1]);
  });
});

describe('partLoop edge cases', () => {
  const p = (
    roman: string[],
    loop: string[],
    chords: string[] = roman
  ): Pick<SongPart, 'chords' | 'roman' | 'loop'> => ({
    chords,
    roman,
    loop,
  });

  it('is null without a loop, without bars, or when the loop is longer than the part', () => {
    expect(partLoop(p(['I', 'V', 'I', 'V'], []))).toBeNull();
    expect(partLoop(p([], ['I']))).toBeNull();
    expect(partLoop(p(['I', 'V'], ['I', 'V']))).toBeNull();
  });

  it('accepts a part that fits the loop exactly twice', () => {
    expect(partLoop(p(['I', 'V', 'I', 'V'], ['I', 'V']))?.times).toBe(2);
  });

  it('rounds the number of runs down when the part ends in a partial run', () => {
    expect(partLoop(p(['I', 'V', 'I', 'V', 'I'], ['I', 'V']))?.times).toBe(2);
  });

  it('finds a loop that does not start at the first bar and takes the chords from there', () => {
    const out = partLoop(p(['IV', 'I', 'V', 'I', 'V'], ['I', 'V'], ['F', 'C', 'G', 'C', 'G']));
    expect(out).toEqual({ chords: ['C', 'G'], roman: ['I', 'V'], times: 2 });
  });

  it('is null when the loop never appears in the numerals', () => {
    expect(partLoop(p(['I', 'IV', 'I', 'IV'], ['I', 'V']))).toBeNull();
  });

  it('works for a loop of one bar', () => {
    expect(partLoop(p(['I', 'I'], ['I']))).toEqual({ chords: ['I'], roman: ['I'], times: 2 });
  });

  it('gives fewer chords than the loop when the chord list is short', () => {
    expect(partLoop(p(['I', 'V', 'I', 'V'], ['I', 'V'], ['C']))?.chords).toEqual(['C']);
  });

  it('does not mutate its input', () => {
    const part = Object.freeze(p(['I', 'V', 'I', 'V'], ['I', 'V']));
    expect(() => partLoop(part)).not.toThrow();
  });
});

describe('patternCells edge cases', () => {
  it('is empty for an empty pattern', () => {
    expect(patternCells('')).toEqual([]);
  });

  it('reads unknown marks as rests', () => {
    expect(patternCells('?-ą😀').map((c) => c.level)).toEqual(['off', 'off', 'off', 'off']);
  });

  it('marks the beat on every fourth sixteenth also in a 17-mark pattern', () => {
    const beats = patternCells('.'.repeat(17)).flatMap((c, i) => (c.isBeat ? [i] : []));
    expect(beats).toEqual([0, 4, 8, 12, 16]);
  });

  it('is case sensitive: X is on, x is half', () => {
    expect(patternCells('Xx').map((c) => c.level)).toEqual(['on', 'half']);
  });
});

describe('riffCells edge cases', () => {
  const total = (cells: { span: number }[]) => cells.reduce((sum, c) => sum + c.span, 0);

  it('fills the bar with rests for an empty riff', () => {
    const cells = riffCells([], 16, true);
    expect(cells).toHaveLength(16);
    expect(cells.every((c) => c.level === 'off')).toBe(true);
  });

  it('gives no cells for a bar of 0 sixteenths', () => {
    expect(riffCells([note(0, 4)], 0, true)).toEqual([]);
  });

  it('leaves out a note exactly at the end of the bar and negative slots', () => {
    const cells = riffCells([note(16, 2), note(-3, 2)], 16, true);
    expect(cells.every((c) => c.level === 'off')).toBe(true);
    expect(total(cells)).toBe(16);
  });

  it('gives a note of 0 sixteenths a one-sixteenth cell', () => {
    const cells = riffCells([note(2, 0)], 16, true);
    expect(cells[2]).toMatchObject({ level: 'on', span: 1, text: 'E2' });
    expect(total(cells)).toBe(16);
  });

  it('cuts a long note at the end of the bar', () => {
    const cells = riffCells([note(14, 99)], 16, true);
    expect(cells.at(-1)).toMatchObject({ level: 'on', span: 2 });
    expect(total(cells)).toBe(16);
  });

  it('keeps the first of two notes on the same slot', () => {
    const cells = riffCells([note(0, 4, 'E2'), note(0, 4, 'A2')], 16, true);
    expect(cells[0].text).toBe('E2');
    expect(total(cells)).toBe(16);
  });

  it('gives the same cells whatever order the notes come in, and does not mutate the riff', () => {
    const riff = Object.freeze([note(8, 2, 'A2'), note(0, 2, 'E2')]) as BassNote[];
    expect(riffCells(riff, 16, true)).toEqual(
      riffCells([note(0, 2, 'E2'), note(8, 2, 'A2')], 16, true)
    );
    expect(riff.map((n) => n.slot)).toEqual([8, 0]);
  });

  it('writes no names when asked not to, also for Polish note text', () => {
    expect(riffCells([note(0, 2, 'Żółć')], 16, false)[0].text).toBe('');
    expect(riffCells([note(0, 2, 'Żółć')], 16, true)[0].text).toBe('Żółć');
  });

  it('covers a 4-slot bar exactly, whatever the notes do', () => {
    expect(total(riffCells([note(1, 9), note(2, 1), note(9, 1)], 4, true))).toBe(4);
  });
});

describe('splitKey edge cases', () => {
  it.each([
    ['F# minor', { tonic: 'F#', isMinor: true }],
    ['  A   minor  ', { tonic: 'A', isMinor: true }],
    ['A Minor', { tonic: 'A', isMinor: true }],
    ['Bb major', { tonic: 'Bb', isMinor: false }],
    ['Eb', { tonic: 'Eb', isMinor: false }],
    ['A minor harmonic', { tonic: 'A', isMinor: true }],
    ['C dorian', { tonic: 'C', isMinor: false }],
  ])('reads %p', (key, expected) => {
    expect(splitKey(key)).toEqual(expected);
  });

  it('gives an empty tonic and major for an empty or blank key', () => {
    expect(splitKey('')).toEqual({ tonic: '', isMinor: false });
    expect(splitKey('   ')).toEqual({ tonic: '', isMinor: false });
  });
});

describe('partRuns edge cases', () => {
  const p = (
    name: string | null,
    label: string,
    bars = 4
  ): Pick<SongPart, 'name' | 'label' | 'bars'> => ({
    name,
    label,
    bars,
  });

  it('is empty for no parts and one run of one for one part', () => {
    expect(partRuns([])).toEqual([]);
    expect(partRuns([p('verse', 'A', 8)])).toEqual([{ start: 0, count: 1, bars: 8 }]);
  });

  it('makes one run of 500 identical parts and sums their bars', () => {
    const parts = Array.from({ length: 500 }, () => p('verse', 'A', 2));
    expect(partRuns(parts)).toEqual([{ start: 0, count: 500, bars: 1000 }]);
  });

  it('does not join the same part when something comes between', () => {
    const runs = partRuns([p('verse', 'A'), p('chorus', 'B'), p('verse', 'A')]);
    expect(runs.map((r) => r.start)).toEqual([0, 1, 2]);
  });

  it('joins parts of one name even when their letters differ', () => {
    expect(partRuns([p('verse', 'A'), p('verse', 'B')])).toHaveLength(1);
  });

  it('counts parts of 0 bars in a run without adding bars', () => {
    expect(partRuns([p(null, 'A', 0), p(null, 'A', 0)])).toEqual([{ start: 0, count: 2, bars: 0 }]);
  });

  it('keeps the run starts and counts consistent with the number of parts', () => {
    const parts = [p('intro', 'A'), p('intro', 'A'), p('verse', 'B'), p(null, 'C'), p(null, 'C')];
    const runs = partRuns(parts);
    expect(runs.reduce((n, r) => n + r.count, 0)).toBe(parts.length);
    expect(runs.map((r) => r.start)).toEqual([0, 2, 3]);
  });
});

describe('withTonicNumerals edge cases', () => {
  const part = (roman: string[], loop: string[]) => ({ roman, loop });

  it('is empty for no parts', () => {
    expect(withTonicNumerals([], true)).toEqual([]);
  });

  it('keeps parts with empty numerals and non-numeral tokens', () => {
    expect(withTonicNumerals([part([], []), part(['N', '?'], ['N'])], true)).toEqual([
      part([], []),
      part(['N', '?'], ['N']),
    ]);
  });

  it('leaves the other fields of the part alone', () => {
    const [out] = withTonicNumerals([{ ...part(['bVII'], ['bVII']), n: 7, label: 'A' }], true);
    expect(out).toEqual({ n: 7, label: 'A', roman: ['VII'], loop: ['VII'] });
  });

  it('does not mutate the parts it was given', () => {
    const parts = [part(['bVII IV'], ['bVII'])];
    const before = JSON.stringify(parts);
    withTonicNumerals(parts, true);
    expect(JSON.stringify(parts)).toBe(before);
  });

  it('changes nothing in a major key', () => {
    const parts = [part(['I', 'bVII', 'IV'], ['I'])];
    expect(withTonicNumerals(parts, false)).toEqual(parts);
  });
});
