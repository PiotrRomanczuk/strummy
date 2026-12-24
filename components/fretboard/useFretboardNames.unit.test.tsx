/**
 * What the board calls its notes, for every key, scale and chord, in English and
 * in Polish names: whatever the switches say, the written name must be the note
 * that sounds.
 */

import { act, renderHook } from '@testing-library/react';

import {
  CHORD_DEFINITIONS,
  CHROMATIC_NOTES,
  SCALE_DEFINITIONS,
  getChordNotes,
  getScaleNotes,
  type NoteName,
  type NoteNaming,
} from '@/lib/music-theory';
import { IntlWrapper, PolishWrapper } from '@/lib/testing/intl-test-utils';

import type { FretMode } from './fretboard.helpers';
import { useFretboardNames } from './useFretboardNames';

type Input = Parameters<typeof useFretboardNames>[0];

const WHITE_KEYS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9 };
/** In the Polish system H is the note English calls B, and B is B-flat. */
const LETTERS: Record<NoteNaming, Record<string, number>> = {
  en: { ...WHITE_KEYS, B: 11 },
  pl: { ...WHITE_KEYS, H: 11, B: 10 },
};

function pitchOf(name: string, naming: NoteNaming): number {
  const signs = [...name.slice(1)].map((sign) => (sign === '#' ? 1 : -1));
  return (LETTERS[naming][name[0]] + signs.reduce((sum, sign) => sum + sign, 0) + 12) % 12;
}

const input = (
  fbKey: NoteName,
  mode: FretMode,
  overlay = '',
  rest: Partial<Input> = {}
): Input => ({
  fbKey,
  mode,
  scaleKey: mode === 'scale' ? overlay : 'major',
  chordKey: mode === 'chord' ? overlay : 'major',
  activeNotes:
    mode === 'scale'
      ? getScaleNotes(fbKey, overlay)
      : mode === 'chord'
        ? getChordNotes(fbKey, overlay)
        : [],
  initialFlats: null,
  initialNaming: null,
  ...rest,
});

const open = (props: Input, wrapper = IntlWrapper) =>
  renderHook((next: Input) => useFretboardNames(next), { initialProps: props, wrapper });

const OVERLAYS: [FretMode, string][] = [
  ...Object.keys(SCALE_DEFINITIONS).map((key): [FretMode, string] => ['scale', key]),
  ...Object.keys(CHORD_DEFINITIONS).map((key): [FretMode, string] => ['chord', key]),
  ['off', ''],
];

describe('every name is the note that sounds', () => {
  const choices = [null, true, false].flatMap((flats) =>
    (['en', 'pl'] as const).map((naming) => ({ flats, naming }))
  );

  it.each(choices)('flats: $flats, names: $naming', ({ flats, naming }) => {
    const picked = { initialFlats: flats, initialNaming: naming };
    const { result, rerender } = open(input('C', 'scale', 'major', picked));
    // Collected and compared once: this walks 300 boards of twelve notes.
    const wrong: string[] = [];
    for (const [mode, overlay] of OVERLAYS) {
      for (const key of CHROMATIC_NOTES) {
        rerender(input(key, mode, overlay, picked));
        const { noteName, keyName } = result.current;
        const where = `${key} ${overlay || mode}`;
        CHROMATIC_NOTES.forEach((note, pitch) => {
          if (pitchOf(noteName(note), naming) !== pitch) wrong.push(`${where}: ${noteName(note)}`);
          // A key button never carries a double sign.
          const isKeyRight =
            pitchOf(keyName(note), naming) === pitch && /^[A-H][#b]?$/.test(keyName(note));
          if (!isKeyRight) wrong.push(`${where}: key button ${keyName(note)}`);
        });
        // The title, the root on the neck and the pressed key button agree.
        if (noteName(key) !== keyName(key)) wrong.push(`${where}: root ${noteName(key)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('the ♯/♭ switch', () => {
  it('follows the key until it is touched, and again once it is handed back', () => {
    const { result, rerender } = open(input('F', 'scale', 'major'));
    expect(result.current).toMatchObject({ useFlats: true, flatsChoice: null });

    act(() => result.current.setUseFlats(false));
    expect(result.current).toMatchObject({ useFlats: false, flatsChoice: false });
    expect(result.current.keyName('A#')).toBe('A#');
    // The scale keeps the spelling of its key all the same.
    expect(result.current.noteName('A#')).toBe('Bb');

    rerender(input('D', 'scale', 'major'));
    act(() => result.current.setUseFlats(null));
    expect(result.current).toMatchObject({ useFlats: false, flatsChoice: null });
    rerender(input('G', 'chord', 'minor'));
    expect(result.current.useFlats).toBe(true);
  });

  it('writes sharps with the overlay off, unless flats were picked', () => {
    const { result } = open(input('F', 'off'));
    expect(result.current.noteName('A#')).toBe('A#');
    act(() => result.current.setUseFlats(true));
    expect(result.current.noteName('A#')).toBe('Bb');
  });
});

describe('H names', () => {
  it('are on in the Polish interface and off in the English one', () => {
    expect(open(input('B', 'scale', 'major')).result.current.noteName('B')).toBe('B');
    expect(open(input('B', 'scale', 'major'), PolishWrapper).result.current.noteName('B')).toBe(
      'H'
    );
  });

  it('a choice wins over the language, and null returns to it', () => {
    const { result } = open(input('F', 'scale', 'major'), PolishWrapper);
    expect(result.current.noteName('A#')).toBe('B');
    act(() => result.current.setNaming('en'));
    expect(result.current.noteName('A#')).toBe('Bb');
    act(() => result.current.setNaming(null));
    expect(result.current).toMatchObject({ naming: 'pl', namingChoice: null });
  });
});

describe('interval names', () => {
  it('come from the overlay for its own tones and are plain for the rest', () => {
    const { result, rerender } = open(input('F', 'scale', 'lydian'));
    expect(result.current.intervalName(6)).toBe('#4');
    expect(result.current.intervalName(5)).toBe('4');
    rerender(input('F', 'chord', 'dim7'));
    expect(result.current.intervalName(9)).toBe('bb7');
    rerender(input('F', 'off'));
    expect([6, 9].map(result.current.intervalName)).toEqual(['b5', '6']);
  });
});
