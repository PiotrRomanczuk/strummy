// Gate (inventory): writing entry points that no real-database test imports.
//   route:<path>#<METHOD>   exported POST|PUT|PATCH|DELETE handler of app/api/**/route.ts
//   action:<path>#<name>    exported async function / const function of a 'use server' file
// A real-database test is a tracked *.rls.test.ts(x) or *.integration.test.ts(x)
// that does not jest.mock the Supabase client. A test covers an entry point when
// it imports the file (import, require, import()), or the module a route handler
// is re-exported from or wrapped around.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readText, trackedFiles } from './lib.mjs';
import { mocksSupabase, readImports, resolveSpecifier } from './module-imports.mjs';
import { actionExports, routeHandlers } from './write-entrypoints.mjs';

const DB_TEST = /\.(?:rls|integration)\.test\.tsx?$/;
const ROUTE = /^app\/api\/(?:.+\/)?route\.tsx?$/;
const ACTION_CANDIDATE = /^(?:app|lib|components)\/.+\.tsx?$/;
const EXCLUDED = /\.(?:test|spec)\.tsx?$|(?:^|\/)__tests__\/|(?:^|\/)__mocks__\/|^lib\/testing\//;

/** Repo files imported by the real-database tests. */
function importedByDbTests(repoRoot, tracked) {
  const imported = new Set();
  for (const file of tracked) {
    if (!DB_TEST.test(file) || !existsSync(join(repoRoot, file))) continue;
    const text = readText(repoRoot, file);
    if (mocksSupabase(file, text)) continue;
    for (const spec of readImports(text).specs) {
      const target = resolveSpecifier(file, spec, tracked);
      if (target) imported.add(target);
    }
  }
  return imported;
}

/** Counts of everything the gate looked at, plus the uncovered items. */
export function scan(repoRoot) {
  const tracked = new Set(trackedFiles(repoRoot));
  const imported = importedByDbTests(repoRoot, tracked);
  const result = { routes: [], actions: [], uncovered: [] };
  for (const file of [...tracked].filter((f) => existsSync(join(repoRoot, f)))) {
    if (EXCLUDED.test(file)) continue;
    const isRoute = ROUTE.test(file);
    if (!isRoute && !ACTION_CANDIDATE.test(file)) continue;
    const text = readText(repoRoot, file);
    if (isRoute) {
      for (const { method, delegates } of routeHandlers(text)) {
        result.routes.push(`route:${file}#${method}`);
        const targets = [file, ...delegates.map((s) => resolveSpecifier(file, s, tracked))];
        if (!targets.some((t) => t && imported.has(t)))
          result.uncovered.push(`route:${file}#${method}`);
      }
    } else {
      for (const name of actionExports(text)) {
        result.actions.push(`action:${file}#${name}`);
        if (!imported.has(file)) result.uncovered.push(`action:${file}#${name}`);
      }
    }
  }
  return result;
}

const gate = {
  id: 'write-untested-entrypoints',
  title: 'writing routes and server actions that no real-database test imports',
  why: 'A writing route or action needs a test that runs it against the real database as each role: add a *.rls.test.ts or *.integration.test.ts (no jest.mock of lib/supabase) that imports it, then lower the baseline. Routes: exported POST/PUT/PATCH/DELETE of app/api/**/route.ts (also `export const`, `export { x as POST }`, re-exports; a test importing the module a handler is re-exported from or wrapped around counts). Actions: every exported async function or function const of a file starting with the use server directive (reads are not told apart from writes). A test counts when it imports the file by relative path or @/ alias.',
  collect(repoRoot) {
    return scan(repoRoot).uncovered.sort();
  },
};

export default gate;
