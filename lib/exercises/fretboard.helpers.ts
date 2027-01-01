import { findNoteOnString } from '@/lib/music-theory/caged';
import { noteFromIndex, type NoteName } from '@/lib/music-theory/notes';
import { STANDARD_TUNING_MIDI } from '@/lib/music-theory/positions';
import { getScaleNotes } from '@/lib/music-theory/scales';
import type { Bar, TabNote } from './exercise.types';

export const midiOf = ({ string, fret }: TabNote): number => STANDARD_TUNING_MIDI[string] + fret;

export const noteAtMidi = (midi: number): NoteName => noteFromIndex(midi);

/** A note name as part of an exercise key: "F#" → "f-sharp". */
export const noteSlug = (note: NoteName): string => note.toLowerCase().replace('#', '-sharp');

/** The lowest pitch of `note` on a string, at fret `minFret` or above. */
export function lowestMidiOnString(note: NoteName, string: number, minFret = 0): number {
  return STANDARD_TUNING_MIDI[string] + findNoteOnString(string, note, minFret);
}

export const noteOnString = (string: number, midi: number): TabNote => ({
  string,
  fret: midi - STANDARD_TUNING_MIDI[string],
});

/** Where a pitch is played nearest the nut: the highest string that reaches it. */
export function openPosition(midi: number): TabNote {
  const string = STANDARD_TUNING_MIDI.filter((open) => open <= midi).length - 1;
  return noteOnString(string, midi);
}

/** The first `count` pitches of a scale at or above `fromMidi`, ascending. */
export function scaleMidis(
  root: NoteName,
  scaleKey: string,
  fromMidi: number,
  count: number
): number[] {
  const wanted = new Set(getScaleNotes(root, scaleKey));
  const result: number[] = [];
  for (let midi = fromMidi; result.length < count; midi++) {
    if (wanted.has(noteAtMidi(midi))) result.push(midi);
  }
  return result;
}

/** Up and back down, without repeating the top note. */
export function upAndDown<T>(items: readonly T[]): T[] {
  return [...items, ...items.slice(0, -1).reverse()];
}

export function barsOf(notes: readonly TabNote[], size: number): Bar[] {
  const bars: Bar[] = [];
  for (let i = 0; i < notes.length; i += size) bars.push(notes.slice(i, i + size));
  return bars;
}
