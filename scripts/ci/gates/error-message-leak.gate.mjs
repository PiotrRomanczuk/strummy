// Gate: an error's own message sent to the client. error.message of a caught
// error carries database, SQL or library text (constraint names, column names,
// paths) that the caller must never see; the response says what happened in our
// words and the detail goes to the log. Counted: a `NextResponse.json(` /
// `Response.json(` call in app/api/ whose arguments contain `error.message`
// (also err / e / <op>Error such as insertError, `?.`, `(error as X).message`), and, in files starting with the
// use server directive, a `return { ... }` whose `error:` value contains one.
// One item per occurrence, `<path>#<n>` (n = ordinal in the file).
import { balancedBody, stripComments } from './object-keys.mjs';
import { readText, trackedFiles } from './lib.mjs';

const API = /^app\/api\/.+\.tsx?$/;
const ACTION_CANDIDATE = /^(app\/.+\.tsx?|lib\/.+\.ts)$/;
const EXCLUDED = /(\.(test|spec)\.tsx?$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|^lib\/testing\//;
const USE_SERVER = /^\s*(['"])use server\1/;
const RESPONSE_JSON = /\b(?:NextResponse|Response)\s*\.\s*json\s*\(/g;
const RETURN_LITERAL = /\breturn\s*\{/g;
const MESSAGE = String.raw`(?:\b(?:\w*[eE]rr(?:or)?|e)\b|\(\s*(?:\w*[eE]rr(?:or)?|e)\s+as\s+[\w.]+\s*\))\s*\??\.\s*message\b`;
const ANY_MESSAGE = new RegExp(MESSAGE);
const ERROR_VALUE = new RegExp(String.raw`\berror\s*:[^,}]*${MESSAGE}`);

/** Number of literals/calls opened by `pattern` (ends on the opening bracket) whose body matches `test`. */
function countMatching(src, pattern, test) {
  let count = 0;
  for (const match of src.matchAll(pattern)) {
    const open = match.index + match[0].length - 1;
    if (test.test(balancedBody(src, open))) count += 1;
  }
  return count;
}

function occurrences(file, text) {
  const src = stripComments(text);
  let n = 0;
  if (API.test(file)) n += countMatching(src, RESPONSE_JSON, ANY_MESSAGE);
  if (ACTION_CANDIDATE.test(file) && USE_SERVER.test(src)) {
    n += countMatching(src, RETURN_LITERAL, ERROR_VALUE);
  }
  return n;
}

const gate = {
  id: 'error-message-leak',
  title: 'API responses and server-action results carrying error.message',
  why: "Do not send error.message to the client: it leaks database and library text. Return dbErrorResponse(error, 'context') or apiErrorResponse(…) from lib/api/error-response.ts (they log the detail and answer with a fixed message); in a server action return a fixed message and log the error with logger.",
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
