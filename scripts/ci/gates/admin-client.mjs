// Shared scanner of the admin-client gates (admin-client-*.gate.mjs). Not a gate:
// the runner only loads *.gate.mjs. The admin client bypasses row-level security,
// so it stays on the server. Comments are stripped before matching.
import { readText, trackedFiles } from './lib.mjs';
import { stripComments } from './object-keys.mjs';
import { readImports, resolveSpecifier } from './module-imports.mjs';

export const ADMIN_MODULE = 'lib/supabase/admin.ts';
const BARRELS = new Set(['lib/supabase/index.ts']);
const SCANNED = /^(app|components|lib|hooks)\/.+\.tsx?$/;
const EXCLUDED = /(\.(test|spec)\.tsx?$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|^lib\/testing\//;
const CALL = /\bcreateAdminClient\s*\(/;
const DIRECTIVE = /^(?:\s*(['"])([^'"]+)\1\s*;?)+/;

/** Source files of the scanned roots with their comment-stripped text. */
export function scannedSources(repoRoot) {
  const files = trackedFiles(repoRoot);
  const tracked = new Set(files);
  const sources = files
    .filter((file) => SCANNED.test(file) && !EXCLUDED.test(file))
    .map((file) => ({ file, text: stripComments(readText(repoRoot, file)) }));
  return { sources, tracked };
}

/** String directives at the top of the file ('use client', 'use server', ...). */
export function directives(text) {
  const head = text.match(DIRECTIVE)?.[0] ?? '';
  return [...head.matchAll(/(['"])([^'"]+)\1/g)].map((m) => m[2]);
}

export const callsAdminClient = (text) => CALL.test(text);
export const isServerOnly = (text) => /\bimport\s*(['"])server-only\1/.test(text);

/** True when the text imports the admin module (directly, relative, or via a barrel by name). */
export function importsAdminClient(file, text, tracked) {
  const { specs, bindings } = readImports(text);
  for (const spec of specs) {
    const target = resolveSpecifier(file, spec, tracked);
    if (target === ADMIN_MODULE) return true;
    if (BARRELS.has(target) && bindings.get('createAdminClient') === spec) return true;
  }
  return false;
}
