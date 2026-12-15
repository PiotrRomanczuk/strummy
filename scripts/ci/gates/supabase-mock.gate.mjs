// Gate: test files that mock the Supabase client. Mocked clients hide RLS and
// query-shape bugs; the number of such files only goes down.
import { existsSync } from 'node:fs';
import { posix } from 'node:path';
import { readText, trackedFiles } from './lib.mjs';

const TEST_FILE =
  /(\.(test|spec)\.(ts|tsx|js|jsx)$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|(^|\/)jest\.setup[^/]*$/;
const MOCK_CALL = /jest\s*\.\s*(?:mock|doMock|unstable_mockModule)\s*\(\s*(['"`])([^'"`]+)\1/g;

function isSupabaseClient(resolved) {
  return resolved === 'lib/supabase' || resolved.startsWith('lib/supabase/');
}

function resolveSpecifier(file, spec) {
  if (spec.startsWith('@/')) return spec.slice(2);
  if (spec.startsWith('.')) return posix.join(posix.dirname(file), spec);
  return spec;
}

function mocksSupabase(file, text) {
  for (const match of text.matchAll(MOCK_CALL)) {
    if (isSupabaseClient(resolveSpecifier(file, match[2]))) return true;
  }
  return false;
}

const gate = {
  id: 'supabase-mock',
  title: 'Test files that mock the Supabase client',
  why: 'Mocking lib/supabase hides RLS and query bugs. Use the dev stack (lib/testing/rls) or fake only the external service.',
  collect(repoRoot) {
    return trackedFiles(repoRoot)
      .filter((file) => TEST_FILE.test(file))
      .filter((file) => existsSync(`${repoRoot}/${file}`))
      .filter((file) => mocksSupabase(file, readText(repoRoot, file)))
      .sort();
  },
};

export default gate;
