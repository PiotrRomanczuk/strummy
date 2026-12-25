import fs from 'node:fs';
import path from 'node:path';

import type { SupabaseClient } from '@supabase/supabase-js';

import { getStudentId, getTeacherId } from '../helpers/seed-ids';

/**
 * Every screen the audit opens: all `page.tsx` under `app/`, found on disk so
 * a new page is audited without anyone adding it to a list. Dynamic segments
 * are filled with real rows of the dev stack; a route whose row is missing is
 * reported as skipped, never silently dropped.
 */
export type AuditRoute = { file: string; pattern: string; url: string | null };

function pageFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) pageFiles(full, out);
    else if (entry.name === 'page.tsx') out.push(full);
  }
  return out;
}

const toPattern = (file: string): string =>
  '/' +
  file
    .replace(/^app\//, '')
    .replace(/\/?page\.tsx$/, '')
    .split('/')
    .filter((seg) => !/^\(.*\)$/.test(seg))
    .join('/');

async function firstId(
  db: SupabaseClient,
  table: string,
  filter?: [string, string]
): Promise<string | null> {
  let query = db.from(table).select('id').limit(1);
  if (filter) query = query.eq(filter[0], filter[1]);
  const { data } = await query;
  return (data?.[0]?.id as string | undefined) ?? null;
}

/** Pattern prefix → the id that fills its first dynamic segment. */
async function ids(db: SupabaseClient): Promise<Record<string, string | null>> {
  const [studentId, teacherId] = await Promise.all([getStudentId(db), getTeacherId(db)]);
  const [lesson, assignment, song, template, course] = await Promise.all([
    firstId(db, 'lessons', ['student_id', studentId]),
    firstId(db, 'assignments', ['student_id', studentId]),
    firstId(db, 'songs'),
    firstId(db, 'assignment_templates', ['teacher_id', teacherId]),
    firstId(db, 'theoretical_courses'),
  ]);
  return {
    '/dashboard/lessons/': lesson,
    '/dashboard/assignments/templates/': template,
    '/dashboard/assignments/': assignment,
    '/dashboard/songs/': song,
    '/dashboard/users/': studentId,
    '/dashboard/theory/': course,
  };
}

export async function auditRoutes(db: SupabaseClient, root = process.cwd()): Promise<AuditRoute[]> {
  const known = await ids(db);
  const prefixes = Object.keys(known).sort((a, b) => b.length - a.length);
  return pageFiles(path.join(root, 'app'))
    .map((full) => path.relative(root, full))
    .sort()
    .map((file) => {
      const pattern = toPattern(file);
      const dynamic = pattern.match(/\[[^\]]+\]/g) ?? [];
      if (dynamic.length === 0) return { file, pattern, url: pattern };
      const prefix = prefixes.find((p) => pattern.startsWith(p + '['));
      const id = prefix ? known[prefix] : null;
      // One id per route: nested dynamic segments (a theory lesson, a lab tab)
      // need a second row we do not look up here.
      const url = id && dynamic.length === 1 ? pattern.replace(dynamic[0], id) : null;
      return { file, pattern, url };
    });
}

export const isDashboard = (route: AuditRoute): boolean => route.pattern.startsWith('/dashboard');
