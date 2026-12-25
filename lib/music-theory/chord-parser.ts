/**
 * Parse raw chord strings into structured representations.
 */

import { chordFieldNames } from './chord-names';

export interface ParsedChord {
  raw: string;
  root: string;
  quality: 'major' | 'minor' | 'diminished' | 'augmented' | 'suspended' | 'power';
  extension: string;
  bass: string | null;
}

const ROOT_PATTERN = /^([A-G][#b]?)/;

const QUALITY_MAP: Array<[RegExp, ParsedChord['quality']]> = [
  [/^(dim|°|o)/, 'diminished'],
  [/^(aug|\+)/, 'augmented'],
  [/^(sus)/, 'suspended'],
  [/^5$/, 'power'],
  [/^(min|m|-)(?!aj)/, 'minor'],
];

/** "maj" or "M": a plain major chord, or the major seventh when a number follows. */
const MAJOR_WORD = /^(?:[Mm]aj|M)(\d?)/;

/**
 * Parse a single chord token like "Em7" or "F#m7b5/C#".
 */
export function parseChord(raw: string): ParsedChord | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 50) return null;

  const rootMatch = trimmed.match(ROOT_PATTERN);
  if (!rootMatch) return null;

  const root = rootMatch[1];
  let remainder = trimmed.slice(root.length);

  // Handle slash bass note
  let bass: string | null = null;
  const slashIdx = remainder.indexOf('/');
  if (slashIdx !== -1) {
    const bassCandidate = remainder.slice(slashIdx + 1);
    if (ROOT_PATTERN.test(bassCandidate)) {
      bass = bassCandidate.match(ROOT_PATTERN)![1];
      remainder = remainder.slice(0, slashIdx);
    }
  }

  // Determine quality
  let quality: ParsedChord['quality'] = 'major';
  let extension = remainder;

  for (const [pattern, q] of QUALITY_MAP) {
    if (pattern.test(remainder)) {
      quality = q;
      extension = remainder.replace(pattern, '');
      break;
    }
  }

  // "Cmaj" and "CM" are plain C, but "Cmaj7" and "CM7" must not end up as "C7".
  if (MAJOR_WORD.test(remainder)) {
    quality = 'major';
    extension = remainder.replace(MAJOR_WORD, (_, digit: string) => (digit ? `maj${digit}` : ''));
  }

  return { raw: trimmed, root, quality, extension, bass };
}

/**
 * Parse the `chords` column from the DB. Every chord comes back under its English name, whatever the teacher's
 * spelling ("Em, G", "{G,e,b,C}", "Zwrotka: a d E x2"): see `chord-names.ts`.
 */
export function parseChordsColumn(chords: unknown): ParsedChord[] {
  if (!chords || typeof chords !== 'string') return [];
  return chordFieldNames(chords)
    .map(parseChord)
    .filter((p): p is ParsedChord => p !== null);
}
