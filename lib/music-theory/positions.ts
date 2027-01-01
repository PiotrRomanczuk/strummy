import type { CagedPosition, CagedShape } from './caged';
import { getNoteAtFret, STANDARD_TUNING, TOTAL_FRETS, type NoteName } from './notes';

/**
 * Scale positions: the notes a guitarist actually plays in one CAGED position.
 *
 * A CAGED chord shape spans 4–6 frets, which cuts seven-note scales short (the
 * E-shape of A major loses the G# on fret 4). A scale position is instead a
 * five-fret window — one finger per fret plus a stretch — starting one fret
 * below the shape. Across six strings tuned 5-5-5-4-5 semitones apart, five
 * frets per string cover every pitch from the lowest to the highest note
 * without a gap, so no scale tone is ever skipped.
 */

/** MIDI numbers of the open strings in standard tuning, low E (6th) first. */
export const STANDARD_TUNING_MIDI: readonly number[] = [40, 45, 50, 55, 59, 64];

/** Frets in one scale position. */
export const POSITION_WIDTH = 5;

export interface FretWindow {
  startFret: number;
  endFret: number;
}

/** One playable note of a position. `string` follows STANDARD_TUNING (0 = low E). */
export interface PositionNote {
  string: number;
  fret: number;
  note: NoteName;
  midi: number;
}

/** The five-fret window of a scale position, kept on the neck at both ends. */
export function scaleWindow(position: CagedPosition, totalFrets: number = TOTAL_FRETS): FretWindow {
  const highestStart = Math.max(0, totalFrets - (POSITION_WIDTH - 1));
  const startFret = Math.min(Math.max(0, position.startFret - 1), highestStart);
  return { startFret, endFret: Math.min(totalFrets, startFret + POSITION_WIDTH - 1) };
}

/**
 * The notes of `notes` inside `window`, in playing order: low E to high e,
 * low to high fret, each pitch once. Where two strings can play the same
 * pitch (the window's top on one string is the next string's bottom) the
 * lower string keeps it, as in the standard patterns.
 */
export function positionNotes(notes: readonly NoteName[], window: FretWindow): PositionNote[] {
  const wanted = new Set(notes);
  const result: PositionNote[] = [];
  let lastMidi = -1;
  STANDARD_TUNING.forEach((open, string) => {
    for (let fret = window.startFret; fret <= window.endFret; fret++) {
      const note = getNoteAtFret(open, fret);
      const midi = STANDARD_TUNING_MIDI[string] + fret;
      if (!wanted.has(note) || midi <= lastMidi) continue;
      result.push({ string, fret, note, midi });
      lastMidi = midi;
    }
  });
  return result;
}

/**
 * What "play the scale" means in a position: from the lowest root up to the
 * highest root and back down. With fewer than two roots in the position, the
 * whole position up and down.
 */
export function rootToRootRun(notes: readonly PositionNote[], root: NoteName): PositionNote[] {
  const roots = notes.flatMap((n, i) => (n.note === root ? [i] : []));
  const segment =
    roots.length >= 2 ? notes.slice(roots[0], roots[roots.length - 1] + 1) : [...notes];
  if (segment.length < 2) return segment;
  return [...segment, ...segment.slice(0, -1).reverse()];
}

/**
 * The position a run is played in when none is chosen: the E shape (root on
 * the 6th string, the first position students learn), else the lowest one.
 */
export function defaultPosition<T extends { shape: CagedShape }>(
  positions: readonly T[]
): T | undefined {
  return positions.find((p) => p.shape === 'E') ?? positions[0];
}
