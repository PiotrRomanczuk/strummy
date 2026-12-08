// Writing entry points of the app: exported POST/PUT/PATCH/DELETE handlers of
// route files and exported functions of 'use server' files. Not a gate. Reads
// comment-stripped text. For a route handler it also reports the modules the
// handler comes from (a re-export, or the argument of a wrapper such as
// `export const POST = withAuth(handler)`): one level of indirection.
import { stripComments } from './object-keys.mjs';
import { readImports } from './module-imports.mjs';

const METHOD = '(POST|PUT|PATCH|DELETE)';
const FUNCTION_DECL = new RegExp(`\\bexport\\s+(?:async\\s+)?function\\s+${METHOD}\\b`, 'g');
const CONST_DECL = new RegExp(`\\bexport\\s+const\\s+${METHOD}\\b([^;]{0,400})`, 'g');
const EXPORT_LIST = /\bexport\s*\{([^}]*)\}(?:\s*from\s*(['"])([^'"]+)\2)?/g;
const FIRST_ARGUMENT = /=\s*(?:[\w$]+\s*\(\s*)?([\w$]+)/;
const USE_SERVER = /^\s*(['"])use server\1/;
const ACTION_FUNCTION = /\bexport\s+(?:default\s+)?async\s+function\s*\*?\s*([\w$]*)/g;
const ACTION_ARROW =
  /\bexport\s+const\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[\w$]+\s*=>)/g;

/** Specifier a handler named `local` is imported from in this file, or null. */
const sourceOf = (bindings, local) => bindings.get(local) ?? null;

/** [{ method, delegates: [specifier] }] for the exported writing handlers of a route file. */
export function routeHandlers(text) {
  const src = stripComments(text);
  const { bindings } = readImports(text);
  const found = new Map();
  const add = (method, spec) => {
    const entry = found.get(method) ?? { method, delegates: [] };
    if (spec && !entry.delegates.includes(spec)) entry.delegates.push(spec);
    found.set(method, entry);
  };
  for (const m of src.matchAll(FUNCTION_DECL)) add(m[1]);
  for (const m of src.matchAll(CONST_DECL)) {
    const local = FIRST_ARGUMENT.exec(m[2])?.[1];
    add(m[1], local ? sourceOf(bindings, local) : null);
  }
  for (const m of src.matchAll(EXPORT_LIST)) {
    for (const item of m[1].split(',')) {
      const [name, alias] = item.trim().split(/\s+as\s+/);
      const method = new RegExp(`^${METHOD}$`).exec(alias ?? name)?.[1];
      if (method) add(method, m[3] ?? sourceOf(bindings, name));
    }
  }
  return [...found.values()].sort((a, b) => a.method.localeCompare(b.method));
}

/** Names of the exported async functions and function-valued consts of a 'use server' file. */
export function actionExports(text) {
  const src = stripComments(text);
  if (!USE_SERVER.test(src)) return [];
  const names = new Set();
  for (const m of src.matchAll(ACTION_FUNCTION)) names.add(m[1] || 'default');
  for (const m of src.matchAll(ACTION_ARROW)) names.add(m[1]);
  return [...names].sort();
}
