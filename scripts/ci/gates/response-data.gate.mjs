// Gate: a response or server-action result with a top-level `data` field. A
// field called `data` ends up as `data.data.data` at the call site; descriptive
// names (items, user, ...) say what is inside. One item per occurrence,
// `<path>#<n>` (n = ordinal in the file), so the ratchet is on the occurrences.
import { countLiteralsWithKey, stripComments } from './object-keys.mjs';
import { readText, trackedFiles } from './lib.mjs';

const API = /^app\/api\/.+\.tsx?$/;
const ACTION_CANDIDATE = /^(app\/.+\.tsx?|lib\/.+\.ts)$/;
const EXCLUDED = /(\.(test|spec)\.tsx?$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|^lib\/testing\//;
const USE_SERVER = /^\s*(['"])use server\1/;
const RESPONSE_JSON = /\b(?:NextResponse|Response)\s*\.\s*json\s*\(\s*\{/g;
const RETURN_LITERAL = /\breturn\s*\{/g;

function occurrences(file, text) {
  const src = stripComments(text);
  let n = 0;
  if (API.test(file)) n += countLiteralsWithKey(src, RESPONSE_JSON, 'data');
  if (ACTION_CANDIDATE.test(file) && USE_SERVER.test(src)) {
    n += countLiteralsWithKey(src, RETURN_LITERAL, 'data');
  }
  return n;
}

const gate = {
  id: 'response-data',
  title: 'API responses and server-action results with a top-level `data` field',
  why: 'Never use `data` as a response field name (it becomes data.data.data). Name what is inside: items, user, submission, ... Applies to app/api route handlers and files starting with the use server directive.',
  collect(repoRoot) {
    const items = [];
    for (const file of trackedFiles(repoRoot)) {
      if (EXCLUDED.test(file) || !(API.test(file) || ACTION_CANDIDATE.test(file))) continue;
      const count = occurrences(file, readText(repoRoot, file));
      for (let n = 1; n <= count; n += 1) items.push(`${file}#${n}`);
    }
    return items.sort();
  },
};

export default gate;
