import type { RepoExercise } from '../exercise.types';

/**
 * One thing harder in every step: less time to change, then shorter chords. Steps 1 to 3 go round in the
 * direction of the song that follows on the path; the last one makes all six changes, and the hint has the
 * other three tried slowly before it.
 */
export const chordChange: RepoExercise = {
  key: 'chord-change-g-c-d',
  title: 'Zmiana akordów G, C i D',
  topic: 'chords_rhythm',
  level: 'beginner',
  tempo: 60,
  chords: 'G, C, D',
  notes: [
    'Najpierw bez metronomu ułóż każdy chwyt i zagraj struny po kolei, aż wszystkie zabrzmią czysto. C graj od struny 5, D od struny 4.',
    'Uderzaj w dół. Tam, gdzie nie ma uderzeń, przenoś palce do następnego chwytu, nisko nad strunami. Palec serdeczny zawsze stoi na progu 3, zmienia tylko strunę: w G na 1, w D na 2, w C na 5.',
    'Kroki 3 i 4: prawa ręka nie czeka na lewą. Uderzaj w tempie, nawet gdy jeden palec nie stoi jeszcze na miejscu.',
    'Przed krokiem 4 zagraj krok 2 od końca: C, D, G. Gdy jedna zmiana ciągle się spóźnia, ćwicz przez chwilę tylko te dwa chwyty.',
    'Gotowe, gdy krok 4 wychodzi cztery razy z rzędu bez zatrzymania, równo z metronomem w tempie 60.',
  ].join('\n'),
  tab: `
[Krok 1. Jedno uderzenie i zmiana]
e|-3-------|-2-------|-0-------|
B|-0-------|-3-------|-1-------|
G|-0-------|-2-------|-0-------|
D|-0-------|-0-------|-2-------|
A|-2-------|---------|-3-------|
E|-3-------|---------|---------|
   G         D         C
   1 2 3 4   1 2 3 4   1 2 3 4

[Krok 2. Trzy uderzenia i zmiana]
e|-3-3-3---|-2-2-2---|-0-0-0---|
B|-0-0-0---|-3-3-3---|-1-1-1---|
G|-0-0-0---|-2-2-2---|-0-0-0---|
D|-0-0-0---|-0-0-0---|-2-2-2---|
A|-2-2-2---|---------|-3-3-3---|
E|-3-3-3---|---------|---------|
   G         D         C
   1 2 3 4   1 2 3 4   1 2 3 4

[Krok 3. Bez przerwy, po cztery]
e|-3-3-3-3-|-2-2-2-2-|-0-0-0-0-|
B|-0-0-0-0-|-3-3-3-3-|-1-1-1-1-|
G|-0-0-0-0-|-2-2-2-2-|-0-0-0-0-|
D|-0-0-0-0-|-0-0-0-0-|-2-2-2-2-|
A|-2-2-2-2-|---------|-3-3-3-3-|
E|-3-3-3-3-|---------|---------|
   G         D         C
   1 2 3 4   1 2 3 4   1 2 3 4

[Krok 4. Po dwa, w obie strony]
e|-3-3-2-2-|-0-0-2-2-|-3-3-0-0-|
B|-0-0-3-3-|-1-1-3-3-|-0-0-1-1-|
G|-0-0-2-2-|-0-0-2-2-|-0-0-0-0-|
D|-0-0-0-0-|-2-2-0-0-|-0-0-2-2-|
A|-2-2-----|-3-3-----|-2-2-3-3-|
E|-3-3-----|---------|-3-3-----|
   G   D     C   D     G   C
   1 2 3 4   1 2 3 4   1 2 3 4
`.trim(),
};
