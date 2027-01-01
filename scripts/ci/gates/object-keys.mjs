// Source-scanning helpers for the ratchet gates. Not a gate: the runner only
// loads files named *.gate.mjs. Deliberately cheap (no parser): strings and
// comments are skipped, regex literals are not understood.

const QUOTES = new Set(["'", '"', '`']);
const OPEN = new Set(['{', '(', '[']);
const CLOSE = new Set(['}', ')', ']']);
const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[\w$]/;

/** Index just past the string that starts at `start` (a quote character). */
function skipString(src, start) {
  const quote = src[start];
  for (let i = start + 1; i < src.length; i += 1) {
    if (src[i] === '\\') i += 1;
    else if (src[i] === quote) return i + 1;
    else if (quote !== '`' && src[i] === '\n') return i;
  }
  return src.length;
}

/** Replaces comments with spaces (same length, newlines kept); strings stay intact. */
export function stripComments(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const two = src.slice(i, i + 2);
    if (QUOTES.has(src[i])) {
      const end = skipString(src, i);
      out += src.slice(i, end);
      i = end;
    } else if (two === '//' || two === '/*') {
      const end = two === '//' ? src.indexOf('\n', i) : src.indexOf('*/', i) + 2;
      const stop = end < i + 2 && two === '/*' ? src.length : end === -1 ? src.length : end;
      out += src.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else {
      out += src[i];
      i += 1;
    }
  }
  return out;
}

/** Name of the key that starts at `i` at depth 1, or null; `next` = index after it. */
function readKey(src, i) {
  let end = i;
  let name;
  if (QUOTES.has(src[i])) {
    end = skipString(src, i);
    name = src.slice(i + 1, end - 1);
  } else if (IDENT_START.test(src[i])) {
    while (end < src.length && IDENT_PART.test(src[end])) end += 1;
    name = src.slice(i, end);
  } else {
    return null;
  }
  let after = end;
  while (/\s/.test(src[after] ?? '')) after += 1;
  return [':', ',', '}'].includes(src[after]) ? { name, next: end } : null;
}

/** Keys at the top level of the object literal whose `{` is at `open`. */
export function topLevelKeys(src, open) {
  const keys = [];
  let depth = 0;
  let expectKey = false;
  let i = open;
  while (i < src.length) {
    const c = src[i];
    if (OPEN.has(c)) {
      depth += 1;
      expectKey = depth === 1;
    } else if (CLOSE.has(c)) {
      depth -= 1;
      if (depth === 0) break;
    } else if (c === ',' && depth === 1) {
      expectKey = true;
    } else if (QUOTES.has(c) && !(depth === 1 && expectKey)) {
      i = skipString(src, i);
      continue;
    } else if (depth === 1 && expectKey && !/\s/.test(c)) {
      const key = readKey(src, i);
      expectKey = false;
      if (key) {
        keys.push(key.name);
        i = key.next;
        continue;
      }
      if (QUOTES.has(c)) {
        i = skipString(src, i);
        continue;
      }
    }
    i += 1;
  }
  return keys;
}

/** Number of object literals opened by `pattern` (must end on the `{`) whose top-level keys include `key`. */
export function countLiteralsWithKey(src, pattern, key) {
  let count = 0;
  for (const match of src.matchAll(pattern)) {
    const open = match.index + match[0].length - 1;
    if (topLevelKeys(src, open).includes(key)) count += 1;
  }
  return count;
}

/** Text of the bracket group that opens at `open` ((, { or [), brackets included; strings are skipped. */
export function balancedBody(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (QUOTES.has(src[i])) i = skipString(src, i) - 1;
    else if (OPEN.has(src[i])) depth += 1;
    else if (CLOSE.has(src[i]) && (depth -= 1) === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
}
