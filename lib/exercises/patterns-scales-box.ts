import { getActiveCAGEDShapes } from '@/lib/music-theory/caged';
import type { NoteName } from '@/lib/music-theory/notes';
import {
  defaultPosition,
  positionNotes,
  rootToRootRun,
  scaleWindow,
} from '@/lib/music-theory/positions';
import { getScaleNotes } from '@/lib/music-theory/scales';
import {
  ALTERNATE_PICKING,
  THREE_PER_CLICK,
  TWO_PER_CLICK,
  UP_AND_DOWN,
} from './exercise-notes.constants';
import type { ExerciseDraft, TabNote } from './exercise.types';
import {
  barsOf,
  lowestMidiOnString,
  noteOnString,
  noteSlug,
  scaleMidis,
  upAndDown,
} from './fretboard.helpers';

const BOXES = [1, 2, 3, 4, 5] as const;

/** A pentatonic box: two scale notes per string, starting on degree `degree` of the low E. */
function pentatonicBox(root: NoteName, scaleKey: string, degree: number): TabNote[] {
  const startNote = getScaleNotes(root, scaleKey)[degree];
  // From fret 1: an open-string start would put the box at the nut, so it moves to fret 12.
  return scaleMidis(root, scaleKey, lowestMidiOnString(startNote, 0, 1), 12).map((midi, i) =>
    noteOnString(Math.floor(i / 2), midi)
  );
}

function fretSpan(notes: readonly TabNote[]): string {
  const frets = notes.map((note) => note.fret);
  return `progi ${Math.min(...frets)}–${Math.max(...frets)}`;
}

function minorBoxDraft(box: number): ExerciseDraft {
  const degree = box - 1;
  const notes = pentatonicBox('A', 'pentatonic_minor', degree);
  const hint =
    degree === 0
      ? 'Zapamiętaj, gdzie leżą dźwięki A.'
      : 'Ćwiczenie nie zaczyna się od A; na koniec zagraj dźwięk A.';
  return {
    key: `minor-pentatonic-${noteSlug('A')}-box${box}`,
    title: `Pentatonika a-moll, pozycja ${box} (${fretSpan(notes)})`,
    topic: 'scales',
    level: degree === 0 ? 'beginner' : 'intermediate',
    tempo: 70,
    notes: `${UP_AND_DOWN} ${TWO_PER_CLICK} ${hint}`,
    bars: barsOf(upAndDown(notes), 8),
    scale: { root: 'A', scaleKey: 'pentatonic_minor', startDegree: degree },
  };
}

function majorBoxDraft(): ExerciseDraft {
  const notes = pentatonicBox('G', 'pentatonic_major', 0);
  return {
    key: `major-pentatonic-${noteSlug('G')}-box1`,
    title: `Pentatonika G-dur, pozycja 1 (${fretSpan(notes)})`,
    topic: 'scales',
    level: 'beginner',
    tempo: 70,
    notes: `${UP_AND_DOWN} ${TWO_PER_CLICK}`,
    bars: barsOf(upAndDown(notes), 8),
    scale: { root: 'G', scaleKey: 'pentatonic_major', startDegree: 0 },
  };
}

/** Groups of three consecutive scale notes, climbing one step at a time and back down. */
function threesDraft(): ExerciseDraft {
  const box = pentatonicBox('A', 'pentatonic_minor', 0);
  const groups = box.slice(0, -2).map((_, i) => box.slice(i, i + 3));
  const falling = [...groups].reverse().map((group) => [...group].reverse());
  return {
    key: `minor-pentatonic-${noteSlug('A')}-box1-threes`,
    title: 'Pentatonika a-moll, pozycja 1: sekwencja po trzy dźwięki',
    topic: 'scales',
    level: 'intermediate',
    tempo: 60,
    notes: `Akcentuj pierwszą nutę każdej trójki. ${ALTERNATE_PICKING} ${THREE_PER_CLICK}`,
    bars: barsOf([...groups, ...falling].flat(), 6),
    scale: { root: 'A', scaleKey: 'pentatonic_minor', startDegree: 0 },
  };
}

function twoOctaveDraft(): ExerciseDraft {
  const position = defaultPosition(getActiveCAGEDShapes('A'));
  if (!position) throw new Error('No CAGED position for A');
  const notes = positionNotes(getScaleNotes('A', 'natural_minor'), scaleWindow(position));
  const run = rootToRootRun(notes, 'A').map(({ string, fret }) => ({ string, fret }));
  return {
    key: `natural-minor-scale-${noteSlug('A')}-pos5-two-octaves`,
    title: 'Gama a-moll naturalna, dwie oktawy, pozycja V',
    topic: 'scales',
    level: 'intermediate',
    tempo: 70,
    notes: `Od A do A przez dwie oktawy i z powrotem; na strunie G palec wskazujący sięga do progu 4. ${ALTERNATE_PICKING} ${TWO_PER_CLICK}`,
    bars: barsOf(run, 8),
    scale: { root: 'A', scaleKey: 'natural_minor', startDegree: 0 },
  };
}

export function boxScaleDrafts(): ExerciseDraft[] {
  return [...BOXES.map(minorBoxDraft), majorBoxDraft(), threesDraft(), twoOctaveDraft()];
}
