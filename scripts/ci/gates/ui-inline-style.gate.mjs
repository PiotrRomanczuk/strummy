// Gate: static styling written as an inline style object or a style constant
// instead of Tailwind classes with the design tokens (workspace rule
// code-quality.md "Styling in Tailwind projects"; docs/DESIGN_SYSTEM.md "Known
// debt"). Static inline styles are how one screen drifts from the next: they
// bypass the tokens and the shadcn variants. Allowed: a value computed at run
// time (template literal, ternary, call, variable) or a CSS custom property
// (`--cols`). One item per occurrence, `<path>#<n>`.
import { occurrenceItems, screenFiles } from './ui-scan.mjs';

const OPEN = /style=\{\{/g;
// `style={S.card}`, `style={cardStyle}`, `style={{ ...mono }}`: a shared constant.
const CONSTANT_REF = /style=\{(?!\{)\s*(?!props\b|style\b|rest\b)[A-Za-z_$][\w$]*(\.[\w$]+)*\s*\}/g;
const LITERAL_VALUE = /^\s*(-?\d+(\.\d+)?|'[^'$]*'|"[^"$]*")\s*$/;

/** Body of the object literal opened at `start` (index of `style={{`). */
function objectBody(text, start) {
  let depth = 0;
  for (let i = start + 'style={'.length; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}' && --depth === 0) return text.slice(start + 'style={{'.length, i);
  }
  return '';
}

/** True when every property of the object is a literal (or a spread of a constant). */
export function isStaticStyle(body) {
  if (/['"]--|\$\{/.test(body)) return false; // custom property or computed string
  const parts = body
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((part) => {
    if (part.startsWith('...')) return true; // spread of a style constant
    const colon = part.indexOf(':');
    if (colon < 0) return false; // shorthand `{ width }` is a variable
    return LITERAL_VALUE.test(part.slice(colon + 1));
  });
}

export function countStaticStyles(text) {
  let count = [...text.matchAll(CONSTANT_REF)].length;
  for (const match of text.matchAll(OPEN)) {
    if (isStaticStyle(objectBody(text, match.index))) count += 1;
  }
  return count;
}

const gate = {
  id: 'ui-inline-style',
  title: 'Static inline style object or style constant instead of Tailwind token classes',
  why: 'Move the styling into className with the design tokens (bg-card, text-ink-2, border-[var(--rule)], arbitrary values for one-offs) or into the shadcn component variant. `style` stays only for a value computed at run time or a CSS custom property such as --cols.',
  collect(repoRoot) {
    return occurrenceItems(screenFiles(repoRoot), countStaticStyles);
  },
};

export default gate;
