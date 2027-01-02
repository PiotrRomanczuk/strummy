import type { RepoExercise } from '../exercise.types';

/**
 * The palm learns its place on the easiest shape. The three-finger shape comes next, its move last, on the
 * beat that is left free for it.
 */
export const palmMute: RepoExercise = {
  key: 'palm-mute-power-chords-e5-g5-f5',
  title: 'Palm mute na power chordach',
  topic: 'technique',
  level: 'beginner',
  tempo: 70,
  chords: 'E5, G5, F5',
  notes: [
    'Power chord to chwyt na dwóch lub trzech strunach obok siebie. Tutaj są to struny 6, 5 i 4: uderzaj tylko w nie, zawsze w dół. W E5 palce stoją na tych samych progach co w Em.',
    'PM (palm mute) to tłumienie: połóż lekko kant prawej dłoni na strunach tuż przy mostku, czyli tam, gdzie opierają się na korpusie.',
    'Gdy słychać sam stuk, cofnij dłoń do mostka albo oprzyj ją lżej. Gdy struny dalej dzwonią, przesuń ją odrobinę w stronę gryfu. Na długie uderzenie unieś ją tylko trochę.',
    'Kroki 3 i 4: wskazujący na strunie 6, a dwa progi dalej serdeczny na strunie 5 i mały na strunie 4. W kroku 4 po długim uderzeniu poluzuj palce i przesuń cały chwyt, nie odrywając ich od strun.',
    'Gotowe, gdy na własnym nagraniu kroku 4 słychać wyraźnie: krótko, krótko, długo.',
  ].join('\n'),
  tab: `
[Krok 1. Długo, potem krótko]
e|---------|---------|
B|---------|---------|
G|---------|---------|
D|-2---2---|-2---2---|
A|-2---2---|-2---2---|
E|-0---0---|-0---0---|
   E5
   1 2 3 4   1 2 3 4
             PM---

[Krok 2. Krótko, krótko, długo]
e|---------|
B|---------|
G|---------|
D|-2-2-2---|
A|-2-2-2---|
E|-0-0-0---|
   E5
   1 2 3 4
   PM-

[Krok 3. Ten sam rytm, nowy chwyt]
e|---------|
B|---------|
G|---------|
D|-5-5-5---|
A|-5-5-5---|
E|-3-3-3---|
   G5
   1 2 3 4
   PM-

[Krok 4. Przesuń cały chwyt]
e|---------|---------|
B|---------|---------|
G|---------|---------|
D|-5-5-5---|-3-3-3---|
A|-5-5-5---|-3-3-3---|
E|-3-3-3---|-1-1-1---|
   G5        F5
   1 2 3 4   1 2 3 4
   PM-       PM-
`.trim(),
};
