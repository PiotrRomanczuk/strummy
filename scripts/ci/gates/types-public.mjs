// Reads the `public` schema of the generated database.types.ts (the live dev
// schema) as text: no TypeScript import. Not a gate: the runner only loads
// *.gate.mjs. Names are the top-level keys of `Tables` and `Functions`.
import { stripComments } from './object-keys.mjs';

const PARTITION = /_(?:\d{4}_\d{2}|default)$/;

/** Index of the `{` of the first `<name>: {` at or after `from`, or -1. */
function blockOpen(src, name, from) {
  const match = new RegExp(`\\b${name}:\\s*\\{`, 'g');
  match.lastIndex = from;
  const hit = match.exec(src);
  return hit ? hit.index + hit[0].length - 1 : -1;
}

/** Index just past the `}` that closes the `{` at `open`; quoted text is skipped. */
function blockEnd(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      const close = src.indexOf(c, i + 1);
      i = close === -1 ? src.length : close;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return src.length;
}

const KEY_AT_LINE_START = /[ \t]*(?:"([^"]+)"|([A-Za-z_$][\w$]*))[ \t]*\??:/y;

/**
 * Keys at depth 1 of the object whose `{` is at `open`. The generated file puts
 * one key per line and no commas, so a key is what starts a line at depth 1.
 */
function keysOf(src, open) {
  const end = blockEnd(src, open);
  const keys = [];
  let depth = 0;
  for (let i = open; i < end; i += 1) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') {
      i = src.indexOf(c, i + 1);
      if (i === -1) break;
    } else if (c === '{') {
      depth += 1;
    } else if (c === '}') {
      depth -= 1;
    }
    if (depth === 1 && (c === '\n' || c === '{')) {
      KEY_AT_LINE_START.lastIndex = i + 1;
      const key = KEY_AT_LINE_START.exec(src);
      if (key) keys.push(key[1] ?? key[2]);
    }
  }
  return keys;
}

/** A partition of a table that is listed too (`audit_log_2026_01` of `audit_log`). */
const isPartition = (name, all) => PARTITION.test(name) && all.has(name.replace(PARTITION, ''));

/** { tables, functions }: sorted names in schema public; partitions of listed tables left out. */
export function publicNames(typesSource) {
  const src = stripComments(typesSource);
  const schema = blockOpen(src, 'public', 0);
  if (schema === -1) return { tables: [], functions: [] };
  const tablesOpen = blockOpen(src, 'Tables', schema);
  const afterTables = tablesOpen === -1 ? schema : blockEnd(src, tablesOpen);
  const functionsOpen = blockOpen(src, 'Functions', afterTables);
  const allTables = new Set(tablesOpen === -1 ? [] : keysOf(src, tablesOpen));
  const functions = functionsOpen === -1 ? [] : keysOf(src, functionsOpen);
  return {
    tables: [...allTables].filter((name) => !isPartition(name, allTables)).sort(),
    functions: [...new Set(functions)].sort(),
  };
}
