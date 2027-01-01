import type { NoteName } from '@/lib/music-theory/notes';
import { STANDARD_TUNING_MIDI } from '@/lib/music-theory/positions';
import { ALTERNATE_PICKING, THREE_PER_CLICK, TWO_PER_CLICK } from './exercise-notes.constants';
import type { Bar, ExerciseDraft, TabNote } from './exercise.types';
import { lowestMidiOnString, noteOnString, noteSlug } from './fretboard.helpers';

const G_STRING = 3;
const B_STRING = 4;
const HIGH_E_STRING = 5;

type Triad = { root: NoteName; isMinor: boolean };

const TRIADS: readonly Triad[] = [
  { root: 'C', isMinor: false },
  { root: 'G', isMinor: false },
  { root: 'D', isMinor: false },
  { root: 'A', isMinor: true },
  { root: 'E', isMinor: true },
  { root: 'D', isMinor: true },
];

/** Root position on the top three strings: root on G, third on B, fifth on high e. */
function triadShape({ root, isMinor }: Triad): [TabNote, TabNote, TabNote] {
  let rootMidi = lowestMidiOnString(root, G_STRING);
  // The fifth must not fall below the open high e; if it does, go up an octave.
  if (rootMidi + 7 < STANDARD_TUNING_MIDI[HIGH_E_STRING]) rootMidi += 12;
  return [
    noteOnString(G_STRING, rootMidi),
    noteOnString(B_STRING, rootMidi + (isMinor ? 3 : 4)),
    noteOnString(HIGH_E_STRING, rootMidi + 7),
  ];
}

function triadNotes(shape: readonly TabNote[]): string {
  const damping = shape.some((note) => note.fret === 0)
    ? ', a pustą strunę wytłum palcem lub prawą dłonią'
    : '';
  return `Każdy dźwięk ma wybrzmieć osobno: po zagraniu poluzuj palec${damping}. ${ALTERNATE_PICKING} ${TWO_PER_CLICK}`;
}

function triadDraft(triad: Triad): ExerciseDraft {
  const shape = triadShape(triad);
  const [root, third, fifth] = shape;
  const name = triad.isMinor ? `${triad.root.toLowerCase()}-moll` : `${triad.root}-dur`;
  const cycle: Bar = [root, third, fifth, third];
  return {
    key: `triad-arpeggio-${noteSlug(triad.root)}${triad.isMinor ? 'm' : ''}-root-gbe`,
    title: `Pasaż trójdźwięku ${name}`,
    topic: 'technique',
    level: 'intermediate',
    tempo: 70,
    notes: triadNotes(shape),
    bars: [cycle, cycle, [root]],
  };
}

/** Triplets on the B string: pick the first note, hammer the second, pull off the third. */
function legatoDraft(): ExerciseDraft {
  const triplet = (top: number): TabNote[] => [
    { string: B_STRING, fret: 5 },
    { string: B_STRING, fret: top, link: 'h' },
    { string: B_STRING, fret: 5, link: 'p' },
  ];
  const bar = (top: number): Bar => [...triplet(top), ...triplet(top)];
  return {
    key: 'hammer-on-pull-off-b-string-pos5',
    title: 'Hammer-on i pull-off na strunie B',
    topic: 'technique',
    level: 'intermediate',
    tempo: 60,
    notes: `W każdej trioli uderz kostką tylko pierwszą nutę; h = hammer-on, p = pull-off. ${THREE_PER_CLICK}`,
    bars: [bar(7), bar(7), bar(8), bar(8)],
  };
}

export function techniqueDrafts(): ExerciseDraft[] {
  return [...TRIADS.map(triadDraft), legatoDraft()];
}
