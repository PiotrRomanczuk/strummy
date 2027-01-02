import type { RepoExercise } from '../exercise.types';

/** The same two bars three times: the fingers repeat, only the sound and its name change. */
export const capo: RepoExercise = {
  key: 'capo-same-shapes-different-frets',
  title: 'Kapodaster: te same chwyty na różnych progach',
  topic: 'chords_rhythm',
  level: 'beginner',
  tempo: 70,
  chords: 'G, Em, C, D',
  notes: [
    'Kroki 2 i 3: załóż kapodaster (zacisk na gryf) tuż przy progu, od strony główki, i uderz struny po kolei. Gdy któraś brzęczy, dosuń go bliżej progu; gdy akord fałszuje, załóż kapodaster jeszcze raz, nie odciągając strun w bok.',
    'Progi w tabulaturze licz od kapodastra: 0 to pusta struna, a 3 przy kapodastrze na progu 5 to próg 8. W nawiasie stoi akord, który wtedy słychać (F#m to fis-moll).',
    'Krok 2: każdy próg podnosi dźwięk o pół tonu, więc G z kapodastrem na progu 5 to ten sam akord co zwykłe C. Zagraj to G, zdejmij kapodaster i od razu zagraj C: mają brzmieć prawie tak samo.',
    'Gotowe, gdy krok 3 idzie równo w tempie 80, a z pamięci powiesz, jakie akordy w nim słychać.',
  ].join('\n'),
  tab: `
[Krok 1. Bez kapodastra]
e|-3-3-0-0-|-0-0-2-2-|
B|-0-0-0-0-|-1-1-3-3-|
G|-0-0-0-0-|-0-0-2-2-|
D|-0-0-2-2-|-2-2-0-0-|
A|-2-2-2-2-|-3-3-----|
E|-3-3-0-0-|---------|
   G   Em    C   D
   1 2 3 4   1 2 3 4

[Krok 2. Kapodaster na progu 5]
e|-3-3-0-0-|-0-0-2-2-|
B|-0-0-0-0-|-1-1-3-3-|
G|-0-0-0-0-|-0-0-2-2-|
D|-0-0-2-2-|-2-2-0-0-|
A|-2-2-2-2-|-3-3-----|
E|-3-3-0-0-|---------|
   G   Em    C   D
   (C) (Am)  (F) (G)
   1 2 3 4   1 2 3 4

[Krok 3. Kapodaster na progu 2]
e|-3-3-0-0-|-0-0-2-2-|
B|-0-0-0-0-|-1-1-3-3-|
G|-0-0-0-0-|-0-0-2-2-|
D|-0-0-2-2-|-2-2-0-0-|
A|-2-2-2-2-|-3-3-----|
E|-3-3-0-0-|---------|
   G   Em    C   D
   (A) (F#m) (D) (E)
   1 2 3 4   1 2 3 4
`.trim(),
};
