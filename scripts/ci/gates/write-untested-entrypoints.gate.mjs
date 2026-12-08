// Gate (inventory): writing entry points that no real-database test imports.
//   route:<path>#<METHOD>   exported POST|PUT|PATCH|DELETE handler of app/api/**/route.ts
//   action:<path>#<name>    exported async function / const function of a 'use server' file
// A real-database test is a tracked *.rls.test.ts(x), or a *.test.ts(x) that
// imports lib/testing/rls, and that neither jest.mocks the Supabase client nor
// builds a stand-in with createMockQueryBuilder / createMockAuthContext (an
// *.integration.test.ts is not enough: here those run on stand-ins). A test
// covers an entry point when it imports the file at run time (import, require,
// import(); `import type` does not count), or the module a route handler is
// re-exported from or wrapped around.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readText, trackedFiles } from './lib.mjs';
import { mocksSupabase, readImports, resolveSpecifier, specifierPath } from './module-imports.mjs';
import { stripComments } from './object-keys.mjs';
import { actionExports, routeHandlers } from './write-entrypoints.mjs';

const TEST = /\.test\.tsx?$/;
const RLS_TEST = /\.rls\.test\.tsx?$/;
const STAND_IN = /\bcreateMock(?:QueryBuilder|AuthContext)\b/;
const ROUTE = /^app\/api\/(?:.+\/)?route\.tsx?$/;
const ACTION_CANDIDATE = /^(?:app|lib|components)\/.+\.tsx?$/;
const EXCLUDED = /\.(?:test|spec)\.tsx?$|(?:^|\/)__tests__\/|(?:^|\/)__mocks__\/|^lib\/testing\//;

const isRlsHarness = (file, spec) =>
  /^lib\/testing\/rls(?:\/|$)/.test(specifierPath(file, spec) ?? '');

/** Repo files imported by the real-database tests. */
function importedByDbTests(repoRoot, tracked) {
  const imported = new Set();
  for (const file of tracked) {
    if (!TEST.test(file) || !existsSync(join(repoRoot, file))) continue;
    const text = readText(repoRoot, file);
    const { specs } = readImports(text);
    const isRealDb = RLS_TEST.test(file) || [...specs].some((spec) => isRlsHarness(file, spec));
    if (!isRealDb || mocksSupabase(file, text) || STAND_IN.test(stripComments(text))) continue;
    for (const spec of specs) {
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
  why: 'A writing route or action needs a test that runs it against the real database as each role: add a *.rls.test.ts (or a test importing lib/testing/rls; no jest.mock of lib/supabase, no createMockQueryBuilder / createMockAuthContext) that imports it, then lower the baseline. Routes: exported POST/PUT/PATCH/DELETE of app/api/**/route.ts (also `export const`, `export { x as POST }`, re-exports; a test importing the module a handler is re-exported from or wrapped around counts). Actions: every exported async function or function const of a file starting with the use server directive (reads are not told apart from writes). A test counts when it imports the file by relative path or @/ alias.',
  collect(repoRoot) {
    return scan(repoRoot).uncovered.sort();
  },
};

export default gate;
