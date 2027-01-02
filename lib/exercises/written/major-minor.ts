import type { RepoExercise } from '../exercise.types';

/** Hear the pair, find the one note that changes, then tell them apart in any order. */
export const majorMinor: RepoExercise = {
  key: 'ear-major-minor-pairs-e-a-d',
  title: 'Dur czy moll: pary E–Em, A–Am, D–Dm',
  topic: 'chords_rhythm',
  level: 'beginner',
  tempo: null,
  chords: 'E, Em, A, Am, D, Dm',
  notes: [
    'Krok 1: uderz chwyt i pozwól mu wybrzmieć, zanim zagrasz następny. Dur brzmi jaśniej, moll ciemniej. Moll ma na końcu nazwy małe m, a w polskich śpiewnikach jest samą małą literą: „e” to Em.',
    'Krok 2: całą różnicę robi ten jeden dźwięk, o próg niżej.',
    'Krok 3: nazw już nie ma. Po każdym uderzeniu powiedz na głos, dur czy moll, i sprawdź w kroku 1.',
    'Na koniec nagraj telefonem dziesięć takich chwytów w dowolnej kolejności i zapisz ją na kartce.',
    'Gotowe, gdy następnego dnia z samego nagrania powiesz przy każdym chwycie, dur czy moll, i trafisz co najmniej dziewięć razy na dziesięć.',
  ].join('\n'),
  tab: `
[Krok 1. Dur i zaraz moll]
e|-0---0---|-0---0---|-2---1---|
B|-0---0---|-2---1---|-3---3---|
G|-1---0---|-2---2---|-2---2---|
D|-2---2---|-2---2---|-0---0---|
A|-2---2---|-0---0---|---------|
E|-0---0---|---------|---------|
   E   Em    A   Am    D   Dm

[Krok 2. Jedna struna, próg niżej]
e|---------|---------|-2---1---|
B|---------|-2---1---|---------|
G|-1---0---|---------|---------|
D|---------|---------|---------|
A|---------|---------|---------|
E|---------|---------|---------|
   E   Em    A   Am    D   Dm

[Krok 3. Bez nazw: dur czy moll?]
e|-0---0---2---|-0---0---1---|
B|-1---0---3---|-0---2---3---|
G|-2---1---2---|-0---2---2---|
D|-2---2---0---|-2---2---0---|
A|-0---2-------|-2---0-------|
E|-----0-------|-0-----------|
`.trim(),
};
