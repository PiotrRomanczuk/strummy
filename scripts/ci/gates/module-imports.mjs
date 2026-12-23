// Imports of a TS/TSX file and where they point. Not a gate: the runner only
// loads *.gate.mjs. Reads comment-stripped text (object-keys.mjs), so an import
// in a comment does not count. Specifiers: `@/x` = repo root, `./x` and `../x`
// relative; packages resolve to nothing.
import { posix } from 'node:path';
import { stripComments } from './object-keys.mjs';

const FROM_IMPORT = /\b(?:import|export)\s+(type\s+)?([^'"`;]*?)\s*from\s*(['"])([^'"]+)\3/g;
const BARE_IMPORT = /\bimport\s*(['"])([^'"]+)\1/g;
const CALL_IMPORT = /\b(?:require|import)\s*\(\s*(['"`])([^'"`]+)\1\s*\)/g;
const MOCK_CALL = /jest\s*\.\s*(?:mock|doMock|unstable_mockModule)\s*\(\s*(['"`])([^'"`]+)\1/g;
const SUFFIXES = ['', '.ts', '.tsx', '/index.ts', '/index.tsx', '/route.ts'];

/** Repo-relative target of `spec` as written in `file`, or null for a package. */
export function specifierPath(file, spec) {
  if (spec.startsWith('@/')) return spec.slice(2);
  if (spec.startsWith('.')) return posix.join(posix.dirname(file), spec);
  return null;
}

/** The tracked file `spec` points to (extension and index/route forms tried), or null. */
export function resolveSpecifier(file, spec, tracked) {
  const base = specifierPath(file, spec);
  if (base === null) return null;
  return SUFFIXES.map((s) => base + s).find((candidate) => tracked.has(candidate)) ?? null;
}

/** Local names an import clause binds: `a, { b as c }`, `* as ns`. */
function boundNames(clause) {
  const names = [];
  for (const part of clause.replace(/[{}]/g, ',').split(',')) {
    const name = part
      .trim()
      .split(/\s+as\s+/)
      .pop()
      .replace(/^\*\s*as\s+/, '')
      .trim();
    if (/^[\w$]+$/.test(name)) names.push(name);
  }
  return names;
}

/** { specs, bindings }: every specifier the text imports at run time (type-only imports skipped) and { local name -> specifier }. */
export function readImports(text) {
  const src = stripComments(text);
  const specs = new Set();
  const bindings = new Map();
  for (const m of src.matchAll(FROM_IMPORT)) {
    if (m[1]) continue; // `import type` / `export type ... from` is erased at build time
    specs.add(m[4]);
    boundNames(m[2]).forEach((name) => bindings.set(name, m[4]));
  }
  for (const m of src.matchAll(BARE_IMPORT)) specs.add(m[2]);
  for (const m of src.matchAll(CALL_IMPORT)) specs.add(m[2]);
  return { specs, bindings };
}

/** True for `{ type A, type B }`: every name of a braced clause is type-only. */
function isTypeOnlyClause(clause) {
  const braced = clause.match(/^\s*\{([^}]*)\}\s*$/);
  if (!braced) return false;
  const names = braced[1]
    .split(',')
    .map((n) => n.trim())
    .filter(Boolean);
  return names.length > 0 && names.every((n) => /^type\s/.test(n));
}

/**
 * Map { specifier -> 'value' | 'type' } of every import and re-export in the text,
 * type-only ones included (readImports skips them). 'value' when at least one
 * import of that specifier exists at run time.
 */
export function readImportKinds(text) {
  const src = stripComments(text);
  const kinds = new Map();
  const add = (spec, kind) => {
    if (kinds.get(spec) !== 'value') kinds.set(spec, kind);
  };
  for (const m of src.matchAll(FROM_IMPORT)) {
    add(m[4], m[1] || isTypeOnlyClause(m[2]) ? 'type' : 'value');
  }
  for (const m of src.matchAll(BARE_IMPORT)) add(m[2], 'value');
  for (const m of src.matchAll(CALL_IMPORT)) add(m[2], 'value');
  return kinds;
}

/** True when the text mocks the Supabase client (jest.mock of lib/supabase or below). */
export function mocksSupabase(file, text) {
  for (const m of stripComments(text).matchAll(MOCK_CALL)) {
    const target = specifierPath(file, m[2]);
    if (target === 'lib/supabase' || target?.startsWith('lib/supabase/')) return true;
  }
  return false;
}
