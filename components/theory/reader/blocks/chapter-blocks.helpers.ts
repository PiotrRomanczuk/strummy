import type { ChordVoicing } from '@/lib/music-theory/chord-voicings';
import { NOTE_TO_SEMITONE } from '@/lib/music-theory/chromatic';
import { formatNote, noteFromIndex } from '@/lib/music-theory/notes';
import { getScaleNotes } from '@/lib/music-theory/scales';

/** What ChordDiagram draws: a chapter's chord has a name and a shape, nothing else. */
export type DiagramVoicing = Pick<
  ChordVoicing,
  'name' | 'frets' | 'fingers' | 'baseFret' | 'barre'
>;

/** One stroke of a strumming bar: the hand moves on every slot, and hits the strings or not. */
export interface StrumStroke {
  direction: 'down' | 'up';
  isHit: boolean;
}

export type ChapterBlock =
  | { kind: 'bars'; keys: string[]; degrees: number[] }
  | { kind: 'chord'; voicings: DiagramVoicing[] }
  | { kind: 'strum'; metre: string | null; strokes: StrumStroke[] }
  | { kind: 'check'; question: string; answer: string };

export const BLOCK_KINDS = ['bars', 'chord', 'strum', 'check'] as const;

const DEGREES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db']);
const MAX_BARS = 48;
const MAX_CHORDS = 4;
const MAX_STROKES = 16;

const linesOf = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** ```bars — an optional `keys: A, E, G` line, then scale degrees, one per bar (`I I IV V`, `|` allowed). */
function parseBars(text: string): ChapterBlock | null {
  const lines = linesOf(text);
  const keysLine = lines[0]?.match(/^keys?:\s*(.+)$/i);
  const written = keysLine ? keysLine[1].split(/[\s,]+/).filter(Boolean) : [];
  if (written.some((key) => NOTE_TO_SEMITONE[key] === undefined)) return null;
  const tokens = (keysLine ? lines.slice(1) : lines)
    .join(' ')
    .split(/[\s|]+/)
    .filter(Boolean);
  const degrees = tokens.map((token) => DEGREES.indexOf(token));
  if (degrees.length === 0 || degrees.length > MAX_BARS || degrees.includes(-1)) return null;
  return { kind: 'bars', keys: written, degrees };
}

/** `x02210`, or `8-10-10-9-8-8` when a fret has two digits; low E string first. */
function parseFrets(shape: string): (number | null)[] | null {
  const parts = shape.includes('-') ? shape.split('-') : shape.split('');
  if (parts.length !== 6 || !parts.every((part) => /^(x|\d{1,2})$/i.test(part))) return null;
  return parts.map((part) => (part.toLowerCase() === 'x' ? null : Number(part)));
}

/** ```chord — one `Name shape` per line (`Am x02210`), up to four side by side. */
function parseChords(text: string): ChapterBlock | null {
  const lines = linesOf(text);
  if (lines.length === 0 || lines.length > MAX_CHORDS) return null;
  const voicings: DiagramVoicing[] = [];
  for (const line of lines) {
    const [name, shape, ...rest] = line.split(/\s+/);
    const frets = shape ? parseFrets(shape) : null;
    if (!frets || rest.length > 0) return null;
    const fretted = frets.filter((fret): fret is number => fret !== null && fret > 0);
    const isOpenPosition = fretted.every((fret) => fret <= 5);
    const baseFret = isOpenPosition || fretted.length === 0 ? 1 : Math.min(...fretted);
    voicings.push({ name, frets, fingers: frets.map(() => null), baseFret });
  }
  return { kind: 'chord', voicings };
}

/** ```strum — an optional metre line (`4/4`), then `D`, `U` or `-` per slot; `-` is a move without a hit. */
function parseStrum(text: string): ChapterBlock | null {
  const lines = linesOf(text);
  const metre = /^\d{1,2}\/\d{1,2}$/.test(lines[0] ?? '') ? lines[0] : null;
  const tokens = (metre ? lines.slice(1) : lines).join(' ').split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.length > MAX_STROKES) return null;
  if (!tokens.every((token) => /^[DU-]$/.test(token))) return null;
  const strokes = tokens.map((token, slot): StrumStroke => {
    const direction =
      token === 'D' ? 'down' : token === 'U' ? 'up' : slot % 2 === 0 ? 'down' : 'up';
    return { direction, isHit: token !== '-' };
  });
  return { kind: 'strum', metre, strokes };
}

/** ```check — the question, a `---` line, the answer. */
function parseCheck(text: string): ChapterBlock | null {
  const [question, answer, ...rest] = text.split(/^\s*---\s*$/m).map((part) => part.trim());
  if (!question || !answer || rest.length > 0) return null;
  return { kind: 'check', question, answer };
}

const PARSERS: Record<(typeof BLOCK_KINDS)[number], (text: string) => ChapterBlock | null> = {
  bars: parseBars,
  chord: parseChords,
  strum: parseStrum,
  check: parseCheck,
};

/**
 * The music block a fenced code block stands for, or null when the language is
 * not a block name or the text does not parse — then it stays a code block, so
 * a typo shows up as text rather than vanishing.
 */
export function chapterBlock(language: string | null, text: string): ChapterBlock | null {
  const kind = BLOCK_KINDS.find((name) => name === language);
  return kind ? PARSERS[kind](text) : null;
}

/** The chord on a degree of the major scale of `key`, written with flats in flat keys ("Bb", not "A#"). */
export function degreeChord(key: string, degree: number): string {
  const semitone = NOTE_TO_SEMITONE[key] ?? 0;
  const root = noteFromIndex(semitone);
  return formatNote(getScaleNotes(root, 'major')[degree], FLAT_KEYS.has(key));
}

export const degreeName = (degree: number): string => DEGREES[degree] ?? '';
