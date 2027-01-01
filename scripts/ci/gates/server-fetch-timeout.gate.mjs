// Gate: an outgoing fetch on the server with no time limit. A call to a service
// that never answers keeps the request (or the job) open until the platform
// kills it. Server code goes through fetchWithTimeout (lib/fetch-with-timeout.ts)
// or passes a `signal` in the call itself.
//
// Read: lib/ and app/api/ plus every 'use server' file; 'use client' files and
// tests are skipped. Counted: a bare `fetch(` (also globalThis.fetch) whose
// arguments never name `signal`. Options built elsewhere and passed as a
// variable are not followed: write the signal in the call, or use the helper.
// One item per occurrence, `<path>#<n>` (n = ordinal in the file).
import { balancedBody, stripComments } from './object-keys.mjs';
import { readText, trackedFiles } from './lib.mjs';

const SOURCE = /^(app|lib|components|hooks)\/.+\.tsx?$/;
const SERVER_DIR = /^(lib|app\/api)\//;
const EXCLUDED = /(\.(test|spec)\.tsx?$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|^lib\/testing\//;
const USE_SERVER = /^\s*(['"])use server\1/;
const USE_CLIENT = /^\s*(['"])use client\1/;
// Not `obj.fetch(`, `refetch(` or a method named fetch.
const FETCH_CALL = /(?<![.\w$])(?<!\b(?:function|async)\s+)(?:(?:globalThis|window)\.)?fetch\s*\(/g;

// Browser code outside a 'use client' file: path, reason.
export const ALLOW_LIST = [
  ['lib/api-client.ts', "browser client, imported only by 'use client' hooks"],
];
const allowed = new Set(ALLOW_LIST.map(([path]) => path));

function occurrences(file, text) {
  const src = stripComments(text);
  if (USE_CLIENT.test(src)) return 0;
  if (!SERVER_DIR.test(file) && !USE_SERVER.test(src)) return 0;
  let count = 0;
  for (const match of src.matchAll(FETCH_CALL)) {
    const open = match.index + match[0].length - 1;
    if (!/\bsignal\b/.test(balancedBody(src, open))) count += 1;
  }
  return count;
}

const gate = {
  id: 'server-fetch-timeout',
  title: 'server-side fetch calls with no signal',
  why: 'Use fetchWithTimeout(url, init) from lib/fetch-with-timeout.ts (it also retries transient errors), or pass signal: AbortSignal.timeout(ms) in the call.',
  collect(repoRoot) {
    const items = [];
    for (const file of trackedFiles(repoRoot)) {
      if (!SOURCE.test(file) || EXCLUDED.test(file) || allowed.has(file)) continue;
      const count = occurrences(file, readText(repoRoot, file));
      for (let n = 1; n <= count; n += 1) items.push(`${file}#${n}`);
    }
    return items.sort();
  },
};

export default gate;
