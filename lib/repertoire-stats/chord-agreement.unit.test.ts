/**
 * Chord agreement and key parsing of the repertoire statistics (SNG-13): sharps/flats must land on the same
 * pitch class (F# = Gb), a capo and a tuning shift move the sounding triad, and a wrapped shift is signed.
 */

import { parseChordsColumn } from '@/lib/music-theory/chord-parser';

import {
  chordNames,
  chordShare,
  chordShift,
  isChordSymbol,
  knownChords,
  MIN_CHORD_SHARE,
  triad,
} from './chord-agreement';
import { parseKey } from './distributions';

const chord = (symbol: string) => parseChordsColumn(symbol)[0];

describe('triad', () => {
  it('names a sounding triad by pitch class and minor flag', () => {
    expect(triad(chord('C'), 0)).toBe('0');
    expect(triad(chord('Em'), 0)).toBe('4m');
    expect(triad(chord('F#m'), 0)).toBe('6m');
  });

  it('puts enharmonic spellings on the same pitch class', () => {
    expect(triad(chord('F#'), 0)).toBe(triad(chord('Gb'), 0));
    expect(triad(chord('C#m'), 0)).toBe(triad(chord('Dbm'), 0));
    expect(triad(chord('A#'), 0)).toBe(triad(chord('Bb'), 0));
  });

  it('moves up by the shift and wraps around the octave, also for a negative shift', () => {
    expect(triad(chord('B'), 1)).toBe('0');
    expect(triad(chord('C'), -1)).toBe('11');
    expect(triad(chord('E'), 2)).toBe('6');
    expect(triad(chord('C'), -12)).toBe('0');
  });
});

describe('isChordSymbol / knownChords', () => {
  it.each(['C', 'F#', 'Bbm', 'Am7', 'Gsus4', 'Cadd9', 'D/F#', 'Fmaj7', 'G7', 'Bdim', 'E5'])(
    'accepts %s',
    (symbol) => {
      expect(isChordSymbol(chord(symbol))).toBe(true);
    }
  );

  it('keeps chord symbols and drops words, tab lines and notes of the column', () => {
    expect(knownChords('Capo: 2, Am, Bend, G, e|--0--|').map((c) => c.raw.trim())).toEqual([
      'Am',
      'G',
    ]);
  });

  it('reads an array column and a null column', () => {
    expect(knownChords(['Am', 'G']).length).toBe(2);
    expect(knownChords(null)).toEqual([]);
    expect(knownChords('')).toEqual([]);
  });

  it('lists each chord once, in first-seen order', () => {
    expect(chordNames('G, D, G, Em, D')).toEqual(['G', 'D', 'Em']);
    expect(chordNames(null)).toEqual([]);
  });
});

describe('chordShare', () => {
  it('is null without chords on either side', () => {
    expect(chordShare(null, 0, ['G'])).toBeNull();
    expect(chordShare('G', 0, [])).toBeNull();
    expect(chordShare('Capo', 0, ['G'])).toBeNull();
  });

  it('is 1 when every entered shape is heard, F# and Gb alike', () => {
    expect(chordShare('F#m, A, E', 0, ['Gbm', 'A', 'E'])).toBe(1);
  });

  it('adds the capo: Am/G/C/F under capo 2 sound as Bm/A/D/G', () => {
    expect(chordShare('Am, G, C, F', 2, ['Bm', 'A', 'D', 'G'])).toBe(1);
    expect(chordShare('Am, G, C, F', 0, ['Bm', 'A', 'D', 'G'])).toBe(0.25);
  });

  it('rounds to two decimals and counts distinct sounding triads only', () => {
    // 2 of 3 distinct triads heard -> 0.67; the repeated G does not count twice.
    expect(chordShare('G, G, D, Em', 0, ['G', 'D'])).toBe(0.67);
  });

  it('tells a major from a minor chord of the same root', () => {
    expect(chordShare('A', 0, ['Am'])).toBe(0);
  });
});

describe('chordShift', () => {
  it('is null when the chords already agree, or nothing can be compared', () => {
    expect(chordShift('G, D, Em, C', 0, ['G', 'D', 'Em', 'C'])).toBeNull();
    expect(chordShift(null, 0, ['G'])).toBeNull();
    expect(chordShift('G', 0, [])).toBeNull();
  });

  it('finds a half step down (-1) for a guitar tuned down', () => {
    expect(chordShift('Am, G, C, F', 0, ['G#m', 'F#', 'B', 'E'])).toMatchObject({
      shift: -1,
      share: 1,
    });
  });

  it('signs a shift the nearer way round (+5 stays +5, +7 becomes -5)', () => {
    expect(chordShift('C, F, G, Am', 0, ['F', 'Bb', 'C', 'Dm'])?.shift).toBe(5);
    expect(chordShift('C, F, G, Am', 0, ['G', 'C', 'D', 'Em'])?.shift).toBe(-5);
  });

  it('accounts for the capo before looking for a shift', () => {
    // Under capo 2 the shapes sound as the recording: no extra shift is needed.
    expect(chordShift('Am, G, C, F', 2, ['Bm', 'A', 'D', 'G'])).toBeNull();
  });

  it('gives up when no shift reaches the agreement threshold', () => {
    expect(MIN_CHORD_SHARE).toBe(0.6);
    expect(chordShift('C, D, E, F#, G#, A#', 0, ['Cm', 'Dm', 'Em'])).toBeNull();
  });
});

describe('parseKey', () => {
  it.each([
    ['C', { pitch: 0, isMinor: false }],
    ['F#', { pitch: 6, isMinor: false }],
    ['F#m', { pitch: 6, isMinor: true }],
    ['Gbm', { pitch: 6, isMinor: true }],
    ['Bb', { pitch: 10, isMinor: false }],
    ['G#m', { pitch: 8, isMinor: true }],
    ['Em', { pitch: 4, isMinor: true }],
  ])('reads %s', (key, expected) => {
    expect(parseKey(key)).toEqual(expected);
  });

  it.each([null, '', 'H', 'Cmaj', 'minor', 'm', 'X#'])('reads %j as unreadable', (key) => {
    expect(parseKey(key)).toBeNull();
  });
});
