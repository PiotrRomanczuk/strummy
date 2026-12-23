import { ALTERNATE_PICKING, TWO_PER_CLICK } from './exercise-notes.constants';
import type { ExerciseDraft, ExerciseLevel, TabNote } from './exercise.types';
import { barsOf } from './fretboard.helpers';

const ALL_STRINGS = [0, 1, 2, 3, 4, 5] as const;
const SKIPPING_ORDER = [0, 2, 1, 3, 2, 4, 3, 5] as const;
const PERMUTATIONS = ['1324', '1423', '4321', '1243'] as const;

/** One finger per fret: finger 1 sits on `position`. */
function fingerRun(fingers: string, string: number, position: number): TabNote[] {
  return [...fingers].map((finger) => ({ string, fret: position + Number(finger) - 1 }));
}

function acrossStrings(fingers: string, position: number, strings: readonly number[]): TabNote[] {
  return strings.flatMap((string) => fingerRun(fingers, string, position));
}

const dashed = (fingers: string): string => [...fingers].join('-');

const spiderNotes = (lead: string): string => `${lead} ${ALTERNATE_PICKING} ${TWO_PER_CLICK}`;

function draft(
  key: string,
  title: string,
  level: ExerciseLevel,
  lead: string,
  run: readonly TabNote[]
): ExerciseDraft {
  const notes = spiderNotes(lead);
  return { key, title, level, notes, topic: 'warmup', tempo: 60, bars: barsOf(run, 8) };
}

function upDownSpider(position: number, roman: string): ExerciseDraft {
  const run = [
    ...acrossStrings('1234', position, ALL_STRINGS),
    ...acrossStrings('4321', position, [...ALL_STRINGS].reverse()),
  ];
  return draft(
    `spider-1234-pos${position}-up-down`,
    `Pająk 1-2-3-4, pozycja ${roman}`,
    'beginner',
    'Jeden palec na jeden próg, palce blisko strun.',
    run
  );
}

const permutation = (fingers: string): ExerciseDraft =>
  draft(
    `spider-${fingers}-pos5`,
    `Pająk ${dashed(fingers)}, pozycja V`,
    'intermediate',
    `Kolejność palców na każdej strunie: ${dashed(fingers)}.`,
    acrossStrings(fingers, 5, ALL_STRINGS)
  );

export function warmupDrafts(): ExerciseDraft[] {
  const shifting = ALL_STRINGS.flatMap((string) => fingerRun('1234', string, string + 1));
  return [
    upDownSpider(5, 'V'),
    upDownSpider(1, 'I'),
    ...PERMUTATIONS.map(permutation),
    draft(
      'spider-1234-pos5-string-skipping',
      'Pająk 1-2-3-4 z przeskakiwaniem strun, pozycja V',
      'intermediate',
      'Przy przeskoku nie trąć pominiętej struny.',
      acrossStrings('1234', 5, SKIPPING_ORDER)
    ),
    draft(
      'spider-1234-position-shift',
      'Pająk 1-2-3-4 ze zmianą pozycji',
      'beginner',
      'Na każdej kolejnej strunie przesuń rękę o jeden próg w górę, bez przerwy w rytmie.',
      shifting
    ),
  ];
}
