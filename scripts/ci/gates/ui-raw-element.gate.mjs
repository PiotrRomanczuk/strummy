// Gate: a raw HTML control on a screen instead of its shadcn component. Owner
// decision 2026-12-09: buttons, inputs, selects, tables and the rest come only
// from components/ui (shadcn), so every screen looks and behaves the same.
// One item per occurrence, `<path>#<n>`. `<input type="hidden">` is not a
// control and is not counted. Contract: docs/DESIGN_SYSTEM.md "Component contract".
import { occurrenceItems, openingTag, screenFiles } from './ui-scan.mjs';

/** Raw element → the components/ui replacement, printed in the gate's `why`. */
export const REPLACEMENTS = {
  button: 'Button (components/ui/button)',
  input: 'Input, Checkbox or Switch (components/ui/input, checkbox, switch)',
  select: 'Select (components/ui/select)',
  textarea: 'Textarea (components/ui/textarea)',
  label: 'Label (components/ui/label)',
  table: 'DataList (components/shared/DataList) for lists; Table (components/ui/table) inside it',
  thead: 'DataList / TableHeader',
  tbody: 'DataList / TableBody',
  tfoot: 'DataList / TableFooter',
  tr: 'DataList row / TableRow',
  th: 'DataList header / TableHead',
  td: 'DataList cell / TableCell',
  details: 'Accordion (components/ui/accordion)',
  summary: 'AccordionTrigger (components/ui/accordion)',
  progress: 'Progress (components/ui/progress)',
  dialog: 'Dialog / ResponsiveDialog (components/ui/dialog, responsive-dialog)',
};

const TAG = new RegExp(`<(${Object.keys(REPLACEMENTS).join('|')})(?=[\\s/>])`, 'g');
const HIDDEN = /\btype\s*=\s*["'{`]*hidden\b/;

/** Number of raw controls in comment-free TSX. */
export function countRawElements(text) {
  let count = 0;
  for (const match of text.matchAll(TAG)) {
    if (match[1] === 'input' && HIDDEN.test(openingTag(text, match.index))) continue;
    count += 1;
  }
  return count;
}

const gate = {
  id: 'ui-raw-element',
  title: 'Raw HTML control on a screen instead of its shadcn component',
  why: `Use the components/ui (shadcn) component: ${Object.entries(REPLACEMENTS)
    .map(([el, use]) => `<${el}> → ${use}`)
    .join(
      '; '
    )}. Missing one? Add it with the shadcn CLI into components/ui and style it with the design tokens there, never at the call site. Only components/ui renders raw elements.`,
  collect(repoRoot) {
    return occurrenceItems(screenFiles(repoRoot), countRawElements);
  },
};

export default gate;
