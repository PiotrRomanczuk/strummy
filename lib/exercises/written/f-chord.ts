import type { RepoExercise } from '../exercise.types';

/** The index finger takes more strings in every step; the harder the shape, the more time there is to reach it. */
export const fChord: RepoExercise = {
  key: 'f-chord-fmaj7-small-f-barre',
  title: 'F krok po kroku: od Fmaj7 do barre',
  topic: 'chords_rhythm',
  level: 'beginner',
  tempo: 60,
  chords: 'C, Fmaj7, F',
  notes: [
    'Kroki 1 i 2: wskazujący zostaje na strunie 2, a dwa palce przechodzą razem o jedną strunę: środkowy z 4 na 3, serdeczny z 5 na 4. Potem zagraj Am zamiast C: środkowy idzie tak samo, a serdeczny ze struny 3 na 4, o próg dalej.',
    'Krok 2: w F połóż wskazujący płasko, żeby docisnął też strunę 1, a w C znowu postaw go na czubku. Takie F na czterech strunach wystarczy już do grania utworów. Diagram F pokazuje barre z kroku 3.',
    'Krok 3 (barre): połóż wskazujący w poprzek wszystkich strun, lekko na boku i tuż przy progu 1; kciuk z tyłu gryfu, naprzeciw wskazującego. Serdeczny zostaje tam, gdzie w C, środkowy idzie na strunę 3, a mały na strunę 4.',
    'Nie ściskaj na siłę, a gdy dłoń się męczy albo boli, zrób przerwę: barre zwykle zaczyna brzmieć dopiero po kilku tygodniach.',
    'Gotowe, gdy krok 2 cztery razy z rzędu brzmi czysto, a przy F z kroku 3 choć raz odzywa się każda z sześciu strun granych po kolei.',
  ].join('\n'),
  tab: `
[Krok 1. Wskazujący: jedna struna]
e|-0-0-0-0-|-0-0-0-0-|
B|-1-1-1-1-|-1-1-1-1-|
G|-0-0-0-0-|-2-2-2-2-|
D|-2-2-2-2-|-3-3-3-3-|
A|-3-3-3-3-|---------|
E|---------|---------|
   C         Fmaj7
   1 2 3 4   1 2 3 4

[Krok 2. Wskazujący: dwie struny]
e|-0-0-0---|-1-1-1---|
B|-1-1-1---|-1-1-1---|
G|-0-0-0---|-2-2-2---|
D|-2-2-2---|-3-3-3---|
A|-3-3-3---|---------|
E|---------|---------|
   C         F
   1 2 3 4   1 2 3 4

[Krok 3. Wskazujący: sześć strun]
e|-0-------|-1-------|
B|-1-------|-1-------|
G|-0-------|-2-------|
D|-2-------|-3-------|
A|-3-------|-3-------|
E|---------|-1-------|
   C         F
   1 2 3 4   1 2 3 4
`.trim(),
};
