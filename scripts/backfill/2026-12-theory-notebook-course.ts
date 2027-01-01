#!/usr/bin/env tsx
/**
 * Theory course „Podstawy gitary — z notatnika”: the chapters in
 * scripts/backfill/theory-notebook-course/*.md → theoretical_courses + _lessons.
 *
 * The course was written in the app and is published. These files are its text
 * with music blocks added (chord, strum, bars, fretboard, check), so an import
 * finds the course and its chapters by title and UPDATES them in place, live
 * for students at once. Where the course or a chapter title is missing (e.g.
 * on dev), it is created as a draft. Do not pass --publish here: it resets the
 * publish date of every chapter.
 *
 * Usage:
 *   npx tsx scripts/backfill/2026-12-theory-notebook-course.ts --owner <teacher e-mail> --dry-run
 *   npx tsx scripts/backfill/2026-12-theory-notebook-course.ts --owner <e-mail> --commit --remote
 *
 * Targets, drafts and re-runs: see theory-course-import.ts.
 */
import { join } from 'node:path';

import { runAsScript, type CourseSource } from './theory-course-import';

export const NOTEBOOK_COURSE: CourseSource = {
  dir: join(__dirname, 'theory-notebook-course'),
  title: 'Podstawy gitary — z notatnika',
  description:
    'Kurs teoretyczny zebrany z odręcznych notatek: akordy, tonacje, gryf, strumowanie, capo, fingerpicking i czytanie tabulatury.',
  level: 'beginner',
};

if (require.main === module) runAsScript([NOTEBOOK_COURSE]);
