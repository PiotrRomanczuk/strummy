import type { RepoExercise } from '../exercise.types';

export const tuning: RepoExercise = {
  key: 'tuning-tuner-then-by-ear',
  title: 'Strojenie gitary: stroik, potem słuch',
  topic: 'warmup',
  level: 'beginner',
  tempo: null,
  notes: [
    'Krok 1: graj pustą strunę (bez dociskania) i powoli kręć jej kluczem na główce, aż stroik pokaże literę spod zera w tabulaturze, a wskazówka stanie na środku. Niżej stoi numer struny: 6 to najgrubsza. B to po polsku H.',
    'Gdy litera jest inna, poluzuj strunę, aż dźwięk wyraźnie opadnie, i powoli ją napinaj, aż pojawi się właściwa. Potem patrz na wskazówkę: z lewej za nisko, napnij; z prawej za wysoko, poluzuj. Zbyt mocno napięta struna pęka.',
    'Krok 2: graj struny parami i słuchaj. Pierwsza z pary, dociśnięta na progu 5 (palec tuż przy metalu, od strony główki), brzmi tak samo jak druga, pusta; tylko w parze 3 i 2 jest to próg 4.',
    'Krok 3: poluzuj trochę strunę 5. Zagraj strunę 6 na progu 5 i zaraz pustą strunę 5, żeby brzmiały razem. Palec zostaje, a prawa ręka dokręca klucz struny 5: dźwięk faluje coraz wolniej, aż przestaje. Gdy znów faluje, cofnij klucz.',
    'Gotowe, gdy nastroisz ze stroikiem wszystkie struny, a po strojeniu struny 5 ze słuchu stroik pokaże A blisko środka.',
  ].join('\n'),
  tab: `
[Krok 1. Ze stroikiem (tunerem)]
e|-----------0-|
B|---------0---|
G|-------0-----|
D|-----0-------|
A|---0---------|
E|-0-----------|
   E A D G B e
   6 5 4 3 2 1

[Krok 2. Te same dźwięki, parami]
e|-----|-----|-----|-----|---0-|
B|-----|-----|-----|---0-|-5---|
G|-----|-----|---0-|-4---|-----|
D|-----|---0-|-5---|-----|-----|
A|---0-|-5---|-----|-----|-----|
E|-5---|-----|-----|-----|-----|
   6 5   5 4   4 3   3 2   2 1

[Krok 3. Struna 5 ze słuchu]
e|---------|
B|---------|
G|---------|
D|---------|
A|---0---0-|
E|-5---5---|
   6 5 6 5
`.trim(),
};
