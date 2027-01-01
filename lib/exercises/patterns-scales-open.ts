import type { NoteName } from '@/lib/music-theory/notes';
import { ALTERNATE_PICKING, TWO_PER_CLICK, UP_AND_DOWN } from './exercise-notes.constants';
import type { ExerciseDraft } from './exercise.types';
import {
  barsOf,
  lowestMidiOnString,
  noteSlug,
  openPosition,
  scaleMidis,
  upAndDown,
} from './fretboard.helpers';

const MAJOR_ROOTS: readonly NoteName[] = ['C', 'G', 'D', 'A', 'E'];
const MINOR_ROOTS: readonly NoteName[] = ['A', 'E', 'D'];
const LOW_E_STRING = 0;

function octaveDraft(root: NoteName, scaleKey: 'major' | 'natural_minor'): ExerciseDraft {
  const isMajor = scaleKey === 'major';
  const name = isMajor ? `${root}-dur` : `${root.toLowerCase()}-moll`;
  const midis = scaleMidis(root, scaleKey, lowestMidiOnString(root, LOW_E_STRING), 8);
  return {
    key: `${isMajor ? 'major' : 'natural-minor'}-scale-${noteSlug(root)}-open`,
    title: `Gama ${name}${isMajor ? '' : ' naturalna'}, jedna oktawa (pozycja otwarta)`,
    topic: 'scales',
    level: 'beginner',
    tempo: 70,
    notes: `${UP_AND_DOWN} ${TWO_PER_CLICK} Mów głośno nazwy dźwięków.`,
    bars: barsOf(upAndDown(midis).map(openPosition), 8),
    scale: { root, scaleKey, startDegree: 0 },
  };
}

/** C major in thirds: each scale note followed by the one two steps above. */
function thirdsDraft(): ExerciseDraft {
  const midis = scaleMidis('C', 'major', lowestMidiOnString('C', LOW_E_STRING), 9);
  const run = [...midis.slice(0, 7).flatMap((midi, i) => [midi, midis[i + 2]]), midis[7]];
  return {
    key: 'major-scale-c-open-thirds',
    title: 'Gama C-dur w tercjach (pozycja otwarta)',
    topic: 'scales',
    level: 'intermediate',
    tempo: 60,
    notes: `Graj parami: dźwięk gamy i tercja nad nim. ${ALTERNATE_PICKING} ${TWO_PER_CLICK}`,
    bars: barsOf(run.map(openPosition), 8),
    scale: { root: 'C', scaleKey: 'major', startDegree: 0 },
  };
}

export function openScaleDrafts(): ExerciseDraft[] {
  return [
    ...MAJOR_ROOTS.map((root) => octaveDraft(root, 'major')),
    ...MINOR_ROOTS.map((root) => octaveDraft(root, 'natural_minor')),
    thirdsDraft(),
  ];
}
