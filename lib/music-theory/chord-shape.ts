/**
 * A song's chords as guitar shapes a student either knows or not: "Em7", "e",
 * "Em/B" and "Em" are all the Em shape. Read from `songs.chords`, which teachers
 * fill by hand in several dialects: "Am, G", "Bm F# A", "{G,e,b,C}", Polish
 * names ("fis", "h", "H"), section labels and repeat marks ("Refren: a d x2").
 *
 * Chords are taken as written: a sheet with a capo already names the shapes.
 * Extensions, sus/add and slash basses fold into the triad, because a student
 * who plays Em plays Em7 with one finger lifted; a diminished shape stays apart
 * and an augmented one folds into its major triad (the catalogue has a handful).
 *
 * Polish naming is read for H and the -is/-es endings only. A plain "B"/"b" stays
 * the English B/Bm: the teachers' fields that use it ("{G,e,b,C}") mean that, and
 * reading it as B-flat would need the whole field to declare its dialect.
 *
 * A token is a chord only when everything after the root is chord vocabulary
 * (`CHORD_SUFFIX`), so a pasted tab line ("e|--0--|") or a word that starts with
 * A–G ("Chorus", "Bridge") makes the whole field unreadable rather than a C or a B.
 */

import { parseChord } from './chord-parser';
import { NOTE_TO_SEMITONE } from './chromatic';

/** A shape's display name, which is also its identity: "C", "F#m", "Bb", "C#dim". */
export type ChordShape = string;

/** Above this many different shapes the field is a song sheet, not a chord list. */
export const MAX_SHAPES_PER_SONG = 10;

const MAJOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

// Polish/German names: H is B, "is" sharpens, "es"/"s" flattens ("fis", "Cis", "es", "as").
// "f#" is "fis" typed with the sign.
const POLISH_ROOT = /^([A-Ha-h])(is|es|s|#)?(?![a-z#])/;
// After an upper-case root a chord word may follow at once: "Hm7", "Hsus4", "Fism".
const POLISH_ROOT_BEFORE_WORD = /^([A-H])(is|es|s)?(?=m|sus|dim|aug|add)/;
const POLISH_BASS = /\/([A-Ha-h])(is|es|s)?$/;
const SECTION_LABEL = /:$/;
// After the root: quality, extensions, alterations, sus/add — then an optional slash bass.
// "6/9" is an extension, not a slash bass.
const CHORD_SUFFIX = /^(?:maj|Maj|min|dim|aug|sus|add|m|M|o|°|\+|[#b]|\d|\/\d)*(?:\/[A-G][#b]?)?$/;
const CHORD_ROOT = /^[A-G][#b]?/;
const NOISE = /^(?:\|+|\/+|-+|x\d+|\d+x|N\.?C\.?)$/i;
const PARENTHESISED = /\([^)]*\)/g;

const pitchName = (letter: string, accidental: string | undefined): string => {
  const base = letter.toUpperCase() === 'H' ? 'B' : letter.toUpperCase();
  if (accidental === 'is' || accidental === '#') return `${base}#`;
  if (accidental === 'es' || accidental === 's') return `${base}b`;
  return base;
};

/** "fis" → "F#m", "h7" → "Bm7", "Hm" → "Bm", "Cis" → "C#", "G/H" → "G/B"; anything else unchanged. */
export function englishChordName(token: string): string {
  const name = token
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(POLISH_BASS, (_, letter: string, sign?: string) => `/${pitchName(letter, sign)}`);
  const match = name.match(POLISH_ROOT) ?? name.match(POLISH_ROOT_BEFORE_WORD);
  if (!match) return name;
  const [whole, letter, accidental] = match;
  const isMinorByCase = letter === letter.toLowerCase();
  const isPolish = Boolean(accidental) || letter.toUpperCase() === 'H' || isMinorByCase;
  if (!isPolish) return name;
  const rest = name.slice(whole.length);
  return `${pitchName(letter, accidental)}${isMinorByCase ? 'm' : ''}${rest}`;
}

/** The shape of one chord token, or null when the token is not a chord. */
export function chordShape(token: string): ChordShape | null {
  const name = englishChordName(token);
  const root = name.match(CHORD_ROOT)?.[0];
  if (!root || !CHORD_SUFFIX.test(name.slice(root.length))) return null;
  const chord = parseChord(name);
  if (!chord) return null;
  const pitch = NOTE_TO_SEMITONE[chord.root];
  if (pitch === undefined) return null;
  if (chord.quality === 'minor') return `${MINOR_NAMES[pitch]}m`;
  if (chord.quality === 'diminished') return `${MINOR_NAMES[pitch]}dim`;
  return MAJOR_NAMES[pitch];
}

const tokens = (field: string): string[] =>
  field
    .replace(PARENTHESISED, ' ')
    .replace(/[{}"']/g, ' ')
    // "Am-G" is two chords: a hyphen between names is a separator, not a minor sign.
    .split(/[\s,;]+|-(?=[A-Ha-h])/)
    .filter((token) => token && !SECTION_LABEL.test(token) && !NOISE.test(token));

/**
 * The distinct shapes of a `songs.chords` field, in first-seen order. Null when
 * the field holds anything that is not a chord (a pasted tab, "Various") or
 * too many shapes to be a chord list: better leave a song out than count noise.
 */
export function chordShapes(field: string | null | undefined): ChordShape[] | null {
  if (!field?.trim()) return null;
  const shapes: ChordShape[] = [];
  for (const token of tokens(field)) {
    const shape = chordShape(token);
    if (!shape) return null;
    if (!shapes.includes(shape)) shapes.push(shape);
  }
  if (shapes.length === 0 || shapes.length > MAX_SHAPES_PER_SONG) return null;
  return shapes;
}
