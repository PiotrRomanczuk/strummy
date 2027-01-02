import type { PathStep, RecordingPathLevel } from './recording-path.types';

const song = (title: string, author: string): PathStep => ({ type: 'song', title, author });
/** Without a key: nobody has written the exercise yet, and its step says so. */
const exercise = (title: string, exerciseKey: string | null = null): PathStep => ({
  type: 'exercise',
  title,
  exerciseKey,
});

/**
 * What the owner records for beginners, easiest first. The stages follow the beginner skills
 * (`skills.lesson_group` 1-10; 11, a song from memory, repeats a song). Change the order or a song here:
 * the screen, the percentage and the next step follow.
 */
export const BEGINNER_PATH: RecordingPathLevel = {
  id: 'beginner',
  stages: [
    {
      title: 'Gitara gotowa do grania',
      steps: [exercise('Strojenie gitary'), song('Gdy nie ma dzieci', 'Kult')],
    },
    {
      title: 'Akordy otwarte',
      steps: [
        exercise('Rozkład akordu Em', 'arpeggio-pattern-em-bass-32123'),
        song('Three Little Birds', 'Bob Marley'),
      ],
    },
    {
      title: 'Zmiany akordów',
      steps: [exercise('Zmiana G–C–D'), song("Knockin' on Heaven's Door", 'Bob Dylan')],
    },
    {
      title: 'Równe bicie z metronomem',
      steps: [exercise('Ósemki na jednym akordzie'), song('Zombie', 'The Cranberries')],
    },
    {
      title: 'Power chordy i palm muting',
      steps: [exercise('Palm mute na power chordzie'), song('You Really Got Me', 'The Kinks')],
    },
    {
      title: 'Pierwsze F',
      steps: [exercise('F krok po kroku'), song('Zawsze tam gdzie Ty', 'Lady Pank')],
    },
    {
      title: 'Słuch',
      steps: [exercise('Dur czy moll, pary akordów')],
    },
    {
      title: 'Kapodaster',
      steps: [exercise('Te same chwyty na różnych progach'), song('Wonderwall', 'Oasis')],
    },
    {
      title: 'Kostkowanie i slajdy',
      steps: [
        exercise('Gama C-dur, jedna oktawa', 'major-scale-c-open'),
        song('Seven Nation Army', 'The White Stripes'),
      ],
    },
    {
      title: 'Pierwszy cały utwór',
      steps: [song('Have You Ever Seen The Rain', 'Creedence Clearwater Revival')],
    },
  ],
};
