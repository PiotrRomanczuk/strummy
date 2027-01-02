import type { RepoExercise } from '../exercise.types';

/** One chord, so all the attention goes to the strumming hand; step 3 is D-DU-UDU. */
export const strumming: RepoExercise = {
  key: 'strumming-eighths-em-d-du-udu',
  title: 'Ósemki na jednym akordzie (Em)',
  topic: 'chords_rhythm',
  level: 'beginner',
  tempo: 60,
  chords: 'Em',
  notes: [
    'Metronom stuka na cyfry. Ósemki to dwa równe ruchy ręki na jedno stuknięcie: na cyfrę w dół, na „i” w górę. Ręka kołysze się jak wahadło i ani razu nie staje.',
    'W dół uderz cały chwyt, w górę zahacz lekko tylko struny 1, 2 i 3. Pusta kolumna to też ruch, tylko obok strun.',
    'Krok 3: mów w rytm ręki: dół, dół-góra, góra-dół-góra. Pilnuj cyfry 3: ręka mija wtedy struny i lubi stanąć.',
    'Gdy „i” wypada dokładnie w połowie między stuknięciami, podnieś tempo o 5.',
    'Gotowe, gdy przez całą minutę krok 3 zgadza się z metronomem w tempie 80.',
  ].join('\n'),
  tab: `
[Krok 1. Tylko w dół, na cyfry]
e|-0---0---0---0---|
B|-0---0---0---0---|
G|-0---0---0---0---|
D|-2---2---2---2---|
A|-2---2---2---2---|
E|-0---0---0---0---|
   Em
   1 i 2 i 3 i 4 i

[Krok 2. W dół i w górę]
e|-0-0-0-0-0-0-0-0-|
B|-0-0-0-0-0-0-0-0-|
G|-0-0-0-0-0-0-0-0-|
D|-2---2---2---2---|
A|-2---2---2---2---|
E|-0---0---0---0---|
   Em
   1 i 2 i 3 i 4 i

[Krok 3. Dwa ruchy w powietrzu]
e|-0---0-0---0-0-0-|
B|-0---0-0---0-0-0-|
G|-0---0-0---0-0-0-|
D|-2---2-------2---|
A|-2---2-------2---|
E|-0---0-------0---|
   Em
   1 i 2 i 3 i 4 i
`.trim(),
};
