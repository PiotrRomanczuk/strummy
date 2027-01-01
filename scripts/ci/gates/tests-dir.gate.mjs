// Gate: unit tests parked in __tests__/ directories. The convention is tests
// colocated beside their subject (X.test.ts); the number of files in
// __tests__/ only goes down.
import { trackedFiles } from './lib.mjs';

const TEST_IN_DIR = /(^|\/)__tests__\/.*\.test\.tsx?$/;
// The RLS harness keeps its suites together on purpose (documented exception).
const EXCEPTION = 'lib/testing/rls/__tests__/';

const gate = {
  id: 'tests-dir',
  title: 'Test files inside __tests__/ directories',
  why: 'Put the test next to its subject (X.test.ts), see .claude/rules/code-style.md. Only lib/testing/rls/__tests__/ is exempt.',
  collect(repoRoot) {
    return trackedFiles(repoRoot)
      .filter((file) => TEST_IN_DIR.test(file) && !file.startsWith(EXCEPTION))
      .sort();
  },
};

export default gate;
