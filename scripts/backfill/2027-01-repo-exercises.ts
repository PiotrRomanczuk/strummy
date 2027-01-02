#!/usr/bin/env tsx
/**
 * Loads the exercises kept in the repo (`lib/exercises`) into `songs`, where the app shows them as
 * library entries of the category "Ćwiczenia". What gets written is decided in repo-exercises-core.ts.
 *
 * Usage:
 *   npx tsx scripts/backfill/2027-01-repo-exercises.ts (--dry-run | --commit) [--all] [--overwrite] [--production]
 *
 * Without --all it takes only the exercises the recording path asks for: every student sees the
 * library, so adding the rest is the owner's choice. An exercise is known by its `exercise_key`. A second
 * run changes nothing, and one deleted in the app stays deleted. One whose text differs from the repo is
 * listed and left as it is; --overwrite takes it back to the repo's text.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from the shell, then `.env.local`, and
 * prints the database's address first. Production is refused without --production.
 */
import { parseArgs } from 'node:util';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';

import type { RepoExercise } from '@/lib/exercises';

import {
  CONTENT_FIELDS,
  databaseToLoad,
  exercisesToLoad,
  planLoad,
  type ExistingExercise,
  type LoadAction,
} from './repo-exercises-core';

type Options = { commit: boolean; overwrite: boolean };

async function write(db: SupabaseClient, action: LoadAction, overwrite: boolean): Promise<void> {
  const songs = db.from('songs');
  if (action.kind === 'insert') {
    const { error } = await songs.insert(action.row);
    if (error) throw new Error(`${action.key}: ${error.message}`);
  }
  if (action.kind === 'differs' && overwrite) {
    const { error } = await songs.update(action.patch).eq('id', action.id);
    if (error) throw new Error(`${action.key}: ${error.message}`);
  }
}

/** Compares the exercises with the database and, with `commit`, writes what is missing. */
export async function loadExercises(
  db: SupabaseClient,
  exercises: RepoExercise[],
  { commit, overwrite }: Options
): Promise<LoadAction[]> {
  const { data, error } = await db
    .from('songs')
    .select(['id', 'exercise_key', 'deleted_at', ...CONTENT_FIELDS].join(', '))
    .in(
      'exercise_key',
      exercises.map(({ key }) => key)
    );
  if (error) throw new Error(`reading songs: ${error.message}`);
  const actions = planLoad(exercises, data as unknown as ExistingExercise[]);
  // The library lists the newest first, so the first exercise goes in last.
  if (commit) for (const action of [...actions].reverse()) await write(db, action, overwrite);
  return actions;
}

function outcome(action: LoadAction, overwrite: boolean): string {
  if (action.kind !== 'differs') return action.kind;
  const fields = Object.keys(action.patch).join(', ');
  return overwrite ? `overwrite: ${fields}` : `differs, kept (--overwrite replaces it): ${fields}`;
}

async function main(): Promise<void> {
  const flag = { type: 'boolean', default: false } as const;
  const { values } = parseArgs({
    options: { 'dry-run': flag, commit: flag, all: flag, overwrite: flag, production: flag },
  });
  const { commit, overwrite } = values;
  if (commit === values['dry-run']) throw new Error('Say either --dry-run or --commit.');

  loadEnv({ path: '.env.local', quiet: true });
  const { url, key } = databaseToLoad(process.env, values.production);
  console.log(new URL(url).host);
  const db = createClient(url, key, { auth: { persistSession: false } });
  const actions = await loadExercises(db, exercisesToLoad(values.all), { commit, overwrite });
  for (const action of actions) console.log(`  ${action.key}: ${outcome(action, overwrite)}`);
  if (!commit) console.log('Dry run, nothing written.');
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
