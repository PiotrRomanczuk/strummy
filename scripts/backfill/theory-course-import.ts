/**
 * The writing part of a theory-course import, shared by the course scripts in
 * this directory: chapter files of one or more courses → theoretical_courses +
 * theoretical_lessons. What gets written is decided in theory-course-core.ts.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * --commit against anything but localhost also needs --remote. Without
 * --publish a new course and new chapters are drafts: the owner reads them and
 * publishes in the app. --starter marks the course as the shared starter course.
 * Re-running updates chapters by title, never deletes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';

import { parseChapters, planChapters, type ChapterAction } from './theory-course-core';

export interface CourseSource {
  /** Directory with the chapter files (`01-….md`). */
  dir: string;
  title: string;
  description: string;
  level: 'beginner' | 'intermediate' | 'advanced';
}

interface Options {
  owner: string;
  commit: boolean;
  remote: boolean;
  publish: boolean;
  starter: boolean;
}

export function parseArgs(argv: string[]): Options | null {
  const index = argv.indexOf('--owner');
  const owner = index >= 0 ? argv[index + 1] : undefined;
  const commit = argv.includes('--commit');
  if (!owner || commit === argv.includes('--dry-run')) return null;
  return {
    owner,
    commit,
    remote: argv.includes('--remote'),
    publish: argv.includes('--publish'),
    starter: argv.includes('--starter'),
  };
}

export function readChapters(dir: string) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'));
  return parseChapters(
    files.map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }))
  );
}

async function findOwner(db: SupabaseClient, email: string): Promise<string> {
  const { data: profile, error } = await db
    .from('profiles')
    .select('id, is_teacher, is_admin')
    .eq('email', email)
    .single();
  if (error || !profile) throw new Error(`no profile with e-mail ${email}`);
  if (!profile.is_teacher && !profile.is_admin) throw new Error(`${email} is not a teacher`);
  return profile.id as string;
}

async function findCourse(db: SupabaseClient, title: string): Promise<string | null> {
  const { data, error } = await db
    .from('theoretical_courses')
    .select('id')
    .eq('title', title)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw new Error(`${title}: ${error.message}`);
  return (data?.id as string) ?? null;
}

async function writeChapters(
  db: SupabaseClient,
  courseId: string,
  actions: ChapterAction[],
  publish: boolean
) {
  const published = publish ? { is_published: true, published_at: new Date().toISOString() } : {};
  for (const action of actions) {
    const row = {
      ...published,
      title: action.chapter.title,
      excerpt: action.chapter.excerpt,
      content: action.chapter.content,
      sort_order: action.chapter.sortOrder,
    };
    const { error } =
      action.kind === 'update'
        ? await db.from('theoretical_lessons').update(row).eq('id', action.id)
        : await db.from('theoretical_lessons').insert({ ...row, course_id: courseId });
    if (error) throw new Error(`${action.chapter.title}: ${error.message}`);
  }
}

async function writeCourse(
  db: SupabaseClient,
  course: CourseSource,
  found: string | null,
  ownerId: string,
  publish: boolean
): Promise<string> {
  let id = found;
  if (!id) {
    const { dir: _dir, ...row } = course;
    const { data, error } = await db
      .from('theoretical_courses')
      .insert({ ...row, created_by: ownerId, is_published: false })
      .select('id')
      .single();
    if (error || !data) throw new Error(`${course.title}: ${error?.message}`);
    id = data.id as string;
  }
  if (publish) {
    const { error } = await db
      .from('theoretical_courses')
      .update({ is_published: true, published_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(`publish ${course.title}: ${error.message}`);
  }
  return id;
}

async function markStarter(db: SupabaseClient, courseId: string) {
  const { error } = await db
    .from('theoretical_courses')
    .update({ is_starter: true })
    .eq('id', courseId);
  if (error) throw new Error(`mark as starter: ${error.message}`);
}

async function importCourse(
  db: SupabaseClient,
  course: CourseSource,
  ownerId: string,
  options: Options
) {
  const chapters = readChapters(course.dir);
  const found = await findCourse(db, course.title);
  const { data: existing, error } = found
    ? await db.from('theoretical_lessons').select('id, title').eq('course_id', found)
    : { data: [], error: null };
  if (error) throw new Error(`${course.title}: ${error.message}`);
  const actions = planChapters(chapters, existing ?? []);

  console.log(`„${course.title}”: course ${found ? 'exists' : 'will be created'}`);
  for (const a of actions)
    console.log(`  ${a.kind.padEnd(6)} ${a.chapter.sortOrder}. ${a.chapter.title}`);
  if (!options.commit) return;

  const id = await writeCourse(db, course, found, ownerId, options.publish);
  await writeChapters(db, id, actions, options.publish);
  if (options.starter) await markStarter(db, id);
  const state = options.publish ? 'published' : 'new ones are drafts';
  console.log(`  written: course ${id}, ${actions.length} chapters (${state})`);
}

/** Entry point of a course script: parses the arguments and imports each course in turn. */
export async function runImport(courses: CourseSource[]): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (!options) {
    console.error(
      'Usage: … --owner <teacher e-mail> (--dry-run | --commit) [--remote] [--publish] [--starter]'
    );
    process.exit(2);
  }
  loadEnv({ path: '.env.local' });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
  const isLocal = ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);
  if (options.commit && !isLocal && !options.remote) {
    throw new Error(`Refusing to write to ${new URL(url).host} without --remote.`);
  }

  const db = createClient(url, key, { auth: { persistSession: false } });
  const ownerId = await findOwner(db, options.owner);
  console.log(new URL(url).host);
  for (const course of courses) await importCourse(db, course, ownerId, options);
  if (!options.commit) console.log('Dry run — nothing written.');
}

/** Runs a course script's import and exits non-zero with the message on failure. */
export function runAsScript(courses: CourseSource[]): void {
  runImport(courses).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
