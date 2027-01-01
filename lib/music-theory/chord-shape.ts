/**
 * A song's chords as guitar shapes a student either knows or not: "Em7", "e",
 * "Em/B" and "Em" are all the Em shape. How the field is written and what each
 * name means in English is in `chord-names.ts`.
 *
 * Chords are taken as written: a sheet with a capo already names the shapes.
 * Extensions, sus/add and slash basses fold into the triad, because a student
 * who plays Em plays Em7 with one finger lifted; a diminished shape stays apart
 * and an augmented one folds into its major triad (the catalogue has a handful).
 *
 * A token is a chord only when everything after the root is chord vocabulary
 * (`isChordName`), so a pasted tab line ("e|--0--|") or a word that starts with
 * A–G ("Chorus", "Bridge") makes the whole field unreadable rather than a C or a B.
 */

import { chordTokens, englishChordName, isChordName } from './chord-names';
import { parseChord } from './chord-parser';
import { NOTE_TO_SEMITONE } from './chromatic';

/** A shape's display name, which is also its identity: "C", "F#m", "Bb", "C#dim". */
export type ChordShape = string;

/** Above this many different shapes the field is a song sheet, not a chord list. */
export const MAX_SHAPES_PER_SONG = 10;

const MAJOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

const PARENTHESISED = /\([^)]*\)/g;

/** The shape of one chord token, or null when the token is not a chord. */
export function chordShape(token: string): ChordShape | null {
  const name = englishChordName(token);
  if (!isChordName(name)) return null;
  const chord = parseChord(name);
  if (!chord) return null;
  const pitch = NOTE_TO_SEMITONE[chord.root];
  if (pitch === undefined) return null;
  if (chord.quality === 'minor') return `${MINOR_NAMES[pitch]}m`;
  if (chord.quality === 'diminished') return `${MINOR_NAMES[pitch]}dim`;
  return MAJOR_NAMES[pitch];
}

/**
 * The distinct shapes of a `songs.chords` field, in first-seen order. Null when
 * the field holds anything that is not a chord (a pasted tab, "Various") or
 * too many shapes to be a chord list: better leave a song out than count noise.
 */
export function chordShapes(field: string | null | undefined): ChordShape[] | null {
  if (!field?.trim()) return null;
  const shapes: ChordShape[] = [];
  for (const token of chordTokens(field.replace(PARENTHESISED, ' '))) {
    const shape = chordShape(token);
    if (!shape) return null;
    if (!shapes.includes(shape)) shapes.push(shape);
  }
  if (shapes.length === 0 || shapes.length > MAX_SHAPES_PER_SONG) return null;
  return shapes;
}
