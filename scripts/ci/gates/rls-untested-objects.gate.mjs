// Gate (inventory): tables in schema public and security definer functions in
// public that no *.rls.test.ts(x) file mentions. Tables come from the generated
// database.types.ts; definer functions from the migrations (last definition of a
// name; triggers left out), kept only when database.types.ts lists them too.
// One item per object: `table:<name>` or `function:<name>`.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readText } from './lib.mjs';
import { publicFunctions } from './migration-functions.mjs';
import { suiteMentions } from './test-mentions.mjs';
import { publicNames } from './types-public.mjs';

/** Definer functions that exist in the live schema (listed in the types file). */
export function definerFunctions(repoRoot, typeNames) {
  const { defined, dropped } = publicFunctions(repoRoot);
  const live = new Set(typeNames);
  const pick = (map, onlyLive) =>
    [...map.values()]
      .filter((fn) => fn.isDefiner && !fn.isTrigger && (!onlyLive || live.has(fn.name)))
      .map((fn) => fn.name);
  // a name a `drop` removed but the types file still has: an overload lives on
  return [...new Set([...pick(defined, true), ...pick(dropped, true)])].sort();
}

/** { tables, functions } of the repo: every public table and live definer function. */
export function inventory(repoRoot) {
  const typesFile = join(repoRoot, 'database.types.ts');
  const names = existsSync(typesFile)
    ? publicNames(readText(repoRoot, 'database.types.ts'))
    : { tables: [], functions: [] };
  return { tables: names.tables, functions: definerFunctions(repoRoot, names.functions) };
}

const gate = {
  id: 'rls-untested-objects',
  title: 'public tables and security definer functions that no RLS suite mentions',
  why: "Every table and definer function needs a suite that exercises it as each role on the real database: add a *.rls.test.ts (see lib/testing/rls) that names it, then lower the baseline. Tables are read from database.types.ts; definer functions from the last definition in supabase/migrations (triggers excluded, overloads counted by name) that database.types.ts also lists. \"Mentioned\" = the name is a whole string literal in a *.rls.test.ts(x) file, comments ignored (`.from('t')`, `.rpc('f')`); helpers under lib/testing/rls/ do not count.",
  collect(repoRoot) {
    const { tables, functions } = inventory(repoRoot);
    const covered = suiteMentions(repoRoot);
    return [
      ...tables.filter((name) => !covered.has(name)).map((name) => `table:${name}`),
      ...functions.filter((name) => !covered.has(name)).map((name) => `function:${name}`),
    ].sort();
  },
};

export default gate;
