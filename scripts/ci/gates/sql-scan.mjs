// SQL scanning for the migration gates (scripts/ci/README.md, "Migration gates").
// Not a gate: the runner only loads *.gate.mjs. A tokenizer, not a parser: it
// knows -- and nested /* */ comments, '' strings (E'' escapes too), "" quoted
// identifiers and $tag$ dollar quotes, well enough to split statements and to
// tell code from text. Identifiers and clauses: sql-clauses.mjs.
import { trackedFiles } from './lib.mjs';
import { schemaOfSearchPath } from './sql-clauses.mjs';

/** Migrations are immutable once merged: the gates only read versions above this. */
export const GATE_CUTOFF = '20261207000000';
const MIGRATION = /^supabase\/migrations\/(\d{14})_[^/]+\.sql$/;

/** Tracked top-level migration files whose 14-digit version is greater than `cutoff`. */
export function newMigrations(repoRoot, cutoff = GATE_CUTOFF) {
  return trackedFiles(repoRoot).filter((file) => {
    const match = MIGRATION.exec(file);
    return match !== null && Number(match[1]) > Number(cutoff);
  });
}

const IDENT_CHAR = /[\w$\u0080-￿]/;
const DOLLAR_TAG = /\$(?:[A-Za-z_\u0080-￿][\w\u0080-￿]*)?\$/y;
const blank = (text) => text.replace(/[^\n]/g, ' ');

function lineEnd(src, i) {
  const newline = src.indexOf('\n', i);
  return newline === -1 ? src.length : newline;
}

/** Postgres block comments nest. */
function blockEnd(src, i) {
  let depth = 0;
  for (let j = i; j < src.length; j += 1) {
    if (src.startsWith('/*', j)) {
      depth += 1;
      j += 1;
    } else if (src.startsWith('*/', j)) {
      depth -= 1;
      j += 1;
      if (depth === 0) return j + 1;
    }
  }
  return src.length;
}

/** End of a '' string or "" identifier; a doubled quote is an escaped one. */
function quoteEnd(src, i, isEscapeString) {
  const quote = src[i];
  for (let j = i + 1; j < src.length; j += 1) {
    if (isEscapeString && src[j] === '\\') j += 1;
    else if (src[j] === quote && src[j + 1] === quote) j += 1;
    else if (src[j] === quote) return j + 1;
  }
  return src.length;
}

/** E'...': the E is a token of its own, not the last letter of an identifier. */
const isEscapeString = (src, i) =>
  /[eE]/.test(src[i - 1] ?? '') && !IDENT_CHAR.test(src[i - 2] ?? ' ');

function dollarTag(src, i) {
  if (i > 0 && IDENT_CHAR.test(src[i - 1])) return null; // `a$b$` is one identifier
  DOLLAR_TAG.lastIndex = i;
  return DOLLAR_TAG.exec(src)?.[0] ?? null;
}

/** Kind and end of the token at `i`: comment, text (string), body (dollar quote), end (;) or code. */
function readToken(src, i) {
  const two = src.slice(i, i + 2);
  if (two === '--') return { kind: 'comment', end: lineEnd(src, i) };
  if (two === '/*') return { kind: 'text', end: blockEnd(src, i) };
  if (src[i] === "'") return { kind: 'text', end: quoteEnd(src, i, isEscapeString(src, i)) };
  if (src[i] === '"') return { kind: 'code', end: quoteEnd(src, i, false) };
  const tag = src[i] === '$' ? dollarTag(src, i) : null;
  if (!tag) return { kind: src[i] === ';' ? 'end' : 'code', end: i + 1 };
  const close = src.indexOf(tag, i + tag.length);
  const bodyEnd = close === -1 ? src.length : close;
  const body = src.slice(i + tag.length, bodyEnd);
  return { kind: 'body', body, end: close === -1 ? src.length : close + tag.length };
}

/**
 * Statements of `src`, split on top-level semicolons. `text` is the statement
 * with comments, string contents and dollar-quoted bodies blanked (same length
 * as `raw`, so offsets match); `bodies` are the dollar-quoted bodies. `comments`
 * holds the text after every `--`.
 */
export function splitStatements(src) {
  const statements = [];
  const comments = [];
  let start = 0;
  let text = '';
  let bodies = [];
  for (let i = 0; i < src.length;) {
    const token = readToken(src, i);
    const raw = src.slice(i, token.end);
    if (token.kind === 'end') {
      if (text.trim()) statements.push({ text, raw: src.slice(start, i), bodies });
      [start, text, bodies] = [token.end, '', []];
    } else {
      text += token.kind === 'code' ? raw : blank(raw);
    }
    if (token.kind === 'comment') comments.push(raw.slice(2));
    if (token.kind === 'body') bodies.push(token.body);
    i = token.end;
  }
  if (text.trim()) statements.push({ text, raw: src.slice(start), bodies });
  return { statements, comments };
}

/**
 * A migration's statements in file order: the top-level ones and, one level
 * deep, those inside DO blocks (`inDo`), because a DO block runs. Function bodies
 * are stored code and stay blanked.
 */
export function scanSql(src) {
  const { statements, comments } = splitStatements(src);
  const all = [];
  for (const statement of statements) {
    all.push(statement);
    if (!/^\s*do\b/i.test(statement.text)) continue;
    for (const body of statement.bodies) {
      all.push(...splitStatements(body).statements.map((inner) => ({ ...inner, inDo: true })));
    }
  }
  return { statements: all, comments };
}

const SET_SEARCH_PATH =
  /^\s*(?:set\s+(?:session\s+|local\s+)?search_path\s*(?:=|\bto\b)|reset\s+search_path\b)/i;
const IN_DO_COMMAND = /\b(?:create|alter|revoke)\b/gi;

/**
 * Calls fn(text, index, schema) for every command: a top-level statement, or in
 * a DO block each create/alter/revoke (PL/pgSQL puts them after begin, then...).
 * `index` orders statements; `schema` is where an unqualified name lands, which
 * only a top-level SET/RESET search_path changes.
 */
export function eachCommand(statements, fn) {
  let schema = 'public';
  statements.forEach((statement, index) => {
    const set = statement.inDo ? null : SET_SEARCH_PATH.exec(statement.text);
    if (set) schema = schemaOfSearchPath(statement.raw.slice(set[0].length), set[0]);
    const texts = statement.inDo
      ? [...statement.text.matchAll(IN_DO_COMMAND)].map((m) => statement.text.slice(m.index))
      : [statement.text];
    texts.forEach((text) => fn(text, index, schema));
  });
}
