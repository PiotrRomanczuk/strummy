// Shared scanner for the UI-consistency gates (ui-*.gate.mjs). Not a gate: the
// runner only loads files named *.gate.mjs. Contract: docs/DESIGN_SYSTEM.md,
// section "Component contract" (owner decision 2026-12-09: every control comes
// from shadcn — components/ui — and is used the same way everywhere).
import { readText, trackedFiles } from './lib.mjs';

// Screens live in app/ and components/; components/ui is the shadcn registry
// itself, the one place allowed to render raw elements.
const SCANNED = /^(app|components)\/.*\.tsx$/;
const EXCLUDED = [
  /^components\/ui\//,
  /\.(test|spec)\.tsx$/,
  /(^|\/)(opengraph|twitter)-image\.tsx$/, // next/og renders with Satori, not React DOM
  /(^|\/)(icon|apple-icon)\.tsx$/,
];
// Files rendered outside the React DOM (Satori images, e-mail HTML) need raw tags.
const NON_DOM_IMPORT = /from\s+['"](next\/og|@react-email\/[^'"]+|react-dom\/server)['"]/;

/** Drops block and line comments, keeping string contents. Good enough for counting tags. */
export function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** Repo-relative .tsx screen files the UI gates read, each with its comment-free text. */
export function screenFiles(repoRoot, { prefix = null, skip = [] } = {}) {
  const out = [];
  for (const file of trackedFiles(repoRoot)) {
    if (!SCANNED.test(file) || EXCLUDED.some((re) => re.test(file))) continue;
    if (prefix && !prefix.some((p) => file.startsWith(p))) continue;
    if (skip.some((p) => file.startsWith(p))) continue;
    const text = readText(repoRoot, file);
    if (NON_DOM_IMPORT.test(text)) continue;
    out.push({ file, text: stripComments(text) });
  }
  return out;
}

/** `<path>#<n>` items, one per occurrence (n = ordinal in the file), sorted. */
export function occurrenceItems(entries, countIn) {
  const items = [];
  for (const { file, text } of entries) {
    const count = countIn(text, file);
    for (let n = 1; n <= count; n += 1) items.push(`${file}#${n}`);
  }
  return items.sort();
}

/** The opening tag `<name …>` starting at `start`: attributes up to the first `>` outside braces. */
export function openingTag(text, start) {
  let depth = 0;
  for (let i = start + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    else if (ch === '>' && depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}
