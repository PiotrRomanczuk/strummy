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
 * Reads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * --commit against anything but localhost also needs --remote. Without
 * --publish the course and its chapters are drafts: the owner reads them and
 * publishes in the app. Re-running updates chapters by title, never deletes.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';

import { parseChapters, planChapters, type ChapterAction } from './theory-course-core';

const DIR = join(__dirname, 'theory-scales-course');
const COURSE = {
  title: 'Skale — jak działają',
  description:
    'Od dźwięków i półtonów do pozycji CAGED: jak zbudowane są skale durowe, molowe, pentatoniki i skale modalne. Każdy rozdział ma gryf do zagrania.',
  level: 'beginner',
} as const;

interface Options {
  owner: string;
  commit: boolean;
  remote: boolean;
  publish: boolean;
}

export function parseArgs(argv: string[]): Options | null {
  const index = argv.indexOf('--owner');
  const owner = index >= 0 ? argv[index + 1] : undefined;
  const commit = argv.includes('--commit');
  if (!owner || commit === argv.includes('--dry-run')) return null;
  return { owner, commit, remote: argv.includes('--remote'), publish: argv.includes('--publish') };
}

async function findCourse(db: SupabaseClient, ownerEmail: string) {
  const { data: profile, error } = await db
    .from('profiles')
    .select('id, is_teacher, is_admin')
    .eq('email', ownerEmail)
    .single();
  if (error || !profile) throw new Error(`no profile with e-mail ${ownerEmail}`);
  if (!profile.is_teacher && !profile.is_admin) throw new Error(`${ownerEmail} is not a teacher`);
  const { data: course } = await db
    .from('theoretical_courses')
    .select('id')
    .eq('title', COURSE.title)
    .is('deleted_at', null)
    .maybeSingle();
  return { profileId: profile.id as string, courseId: (course?.id as string) ?? null };
}

async function apply(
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

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (!options) {
    console.error('Usage: … --owner <teacher e-mail> (--dry-run | --commit) [--remote]');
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

  const files = readdirSync(DIR).filter((f) => f.endsWith('.md'));
  const chapters = parseChapters(
    files.map((name) => ({ name, text: readFileSync(join(DIR, name), 'utf8') }))
  );
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { profileId, courseId } = await findCourse(db, options.owner);
  const { data: existing } = courseId
    ? await db.from('theoretical_lessons').select('id, title').eq('course_id', courseId)
    : { data: [] };
  const actions = planChapters(chapters, existing ?? []);

  console.log(`${new URL(url).host}: course ${courseId ? 'exists' : 'will be created'}`);
  for (const a of actions)
    console.log(`  ${a.kind.padEnd(6)} ${a.chapter.sortOrder}. ${a.chapter.title}`);
  if (!options.commit) return console.log('Dry run — nothing written.');

  let id = courseId;
  if (!id) {
    const { data, error } = await db
      .from('theoretical_courses')
      .insert({ ...COURSE, created_by: profileId, is_published: false })
      .select('id')
      .single();
    if (error || !data) throw new Error(`course: ${error?.message}`);
    id = data.id as string;
  }
  if (options.publish) {
    const { error } = await db
      .from('theoretical_courses')
      .update({ is_published: true, published_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(`publish: ${error.message}`);
  }
  await apply(db, id, actions, options.publish);
  console.log(
    `Written: course ${id}, ${actions.length} chapters (${options.publish ? 'published' : 'drafts'}).`
  );
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
