#!/usr/bin/env tsx
/**
 * Theory course „Skale — jak działają”: the chapters in
 * scripts/backfill/theory-scales-course/*.md → theoretical_courses + _lessons.
 *
 * Usage:
 *   npx tsx scripts/backfill/2026-12-theory-scales-course.ts --owner <teacher e-mail> --dry-run
 *   npx tsx scripts/backfill/2026-12-theory-scales-course.ts --owner <e-mail> --commit --remote
 *   … --commit --remote --publish   (course and chapters published at once)
 *
 * Targets, drafts and re-runs: see theory-course-import.ts.
 */
import { join } from 'node:path';

import { runAsScript, type CourseSource } from './theory-course-import';

export const SCALES_COURSE: CourseSource = {
  dir: join(__dirname, 'theory-scales-course'),
  title: 'Skale — jak działają',
  description:
    'Od dźwięków i półtonów do pozycji CAGED: jak zbudowane są skale durowe, molowe, pentatoniki i skale modalne. Każdy rozdział ma gryf do zagrania.',
  level: 'beginner',
};

if (require.main === module) runAsScript([SCALES_COURSE]);
