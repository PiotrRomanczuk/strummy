#!/usr/bin/env tsx
/**
 * Five theory courses written as lesson notes (2026-12): the chapters in
 * scripts/backfill/theory-lesson-courses/<course>/*.md → theoretical_courses +
 * _lessons. The chapters use the reader's music blocks (bars, chord, strum,
 * check — docs/app-blueprint/05-chords-theory.md).
 *
 * Usage:
 *   npx tsx scripts/backfill/2026-12-theory-lesson-courses.ts --owner <teacher e-mail> --dry-run
 *   npx tsx scripts/backfill/2026-12-theory-lesson-courses.ts --owner <e-mail> --commit --remote
 *   … --commit --remote --publish   (courses and chapters published at once)
 *
 * Targets, drafts and re-runs: see theory-course-import.ts.
 */
import { join } from 'node:path';

import { runAsScript, type CourseSource } from './theory-course-import';

const dir = (name: string) => join(__dirname, 'theory-lesson-courses', name);

const NOTE_NAMES =
  'Nazwy dźwięków są po polsku: H to angielskie B, a B to angielskie Bb; Cis, Fis, Gis to C#, F#, G#; Es i As to Eb i Ab.';

export const LESSON_COURSES: CourseSource[] = [
  {
    dir: dir('rozgrzewka-i-technika'),
    title: 'Rozgrzewka i technika',
    description:
      'Jak ćwiczyć, żeby ręce robiły to, co chcesz: rozgrzewka, niezależność palców, kostkowanie naprzemienne, legato i gra palcami prawej ręki. Każda lekcja to jedna umiejętność i jedno ćwiczenie do grania z metronomem.\n\nPalce lewej ręki: 1 wskazujący, 2 środkowy, 3 serdeczny, 4 mały. Palce prawej ręki: p kciuk, i wskazujący, m środkowy, a serdeczny.',
    level: 'beginner',
  },
  {
    dir: dir('akordy-i-rytm'),
    title: 'Akordy i rytm',
    description: `Skąd się biorą akordy i jak je grać w rytmie: dur, moll i septymowy, akord kwintowy, barré, akordy w tonacji oraz wartości rytmiczne i bicie.\n\nZapis chwytów: sześć znaków od najgrubszej struny do najcieńszej. Cyfra to próg, 0 to pusta struna, x to struna, której nie gramy. Przykład: x02220 to akord A-dur.\n\n${NOTE_NAMES}`,
    level: 'beginner',
  },
  {
    dir: dir('skale-i-pasaze'),
    title: 'Skale i pasaże',
    description: `Gama durowa i molowa, kształt przesuwalny po gryfie, droga od gamy do akordu i pasażu oraz pentatonika. Po tym kursie wiesz, z jakich dźwięków składa się to, co grasz.\n\n${NOTE_NAMES}`,
    level: 'beginner',
  },
  {
    dir: dir('blues'),
    title: 'Blues',
    description: `Forma dwunastu taktów, rytm shuffle, pentatonika molowa i dźwięki bluesowe. Po tym kursie zagrasz akompaniament bluesa w A i pierwsze własne frazy.\n\n${NOTE_NAMES}`,
    level: 'beginner',
  },
  {
    dir: dir('zagrywki-rockowe'),
    title: 'Zagrywki rockowe',
    description: `Riff i zagrywka, rock and roll z linią basu, pytanie i odpowiedź, podciągnięcie oraz nuta pedałowa. Kurs zakłada, że znasz pentatonikę molową i formę bluesa z kursu „Blues”.\n\n${NOTE_NAMES}`,
    level: 'intermediate',
  },
];

if (require.main === module) runAsScript(LESSON_COURSES);
