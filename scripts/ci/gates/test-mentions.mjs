// Which names an RLS suite mentions. Not a gate. A name is mentioned when it is a
// whole string literal ('name', "name" or `name`) in a tracked *.rls.test.ts(x)
// file, comments excluded: `.from('t')`, `.rpc('f')`. 'songs' does not cover user_songs.
import { readText, trackedFiles } from './lib.mjs';
import { stripComments } from './object-keys.mjs';

const RLS_SUITE = /\.rls\.test\.tsx?$/;
const RLS_HELPER = /^lib\/testing\/rls\/(?!.*\.test\.tsx?$).+\.tsx?$/;
const WHOLE_STRING = /(['"`])([A-Za-z_][\w]*)\1/g;

/** Whole-string identifiers in the comment-stripped text. */
export function stringNames(text) {
  return new Set([...stripComments(text).matchAll(WHOLE_STRING)].map((m) => m[2]));
}

function namesOf(repoRoot, pattern) {
  const names = new Set();
  for (const file of trackedFiles(repoRoot).filter((f) => pattern.test(f))) {
    stringNames(readText(repoRoot, file)).forEach((name) => names.add(name));
  }
  return names;
}

/** Names mentioned in an RLS suite: this is what counts as coverage. */
export const suiteMentions = (repoRoot) => namesOf(repoRoot, RLS_SUITE);

/** Names in the non-test files under lib/testing/rls/ (seeds, fixtures): NOT coverage. */
export const helperMentions = (repoRoot) => namesOf(repoRoot, RLS_HELPER);
