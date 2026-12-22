import type { Element, ElementContent } from 'hast';

/** The language tag of a chapter's interactive-board blocks: ```fretboard. */
export const FRETBOARD_BLOCK = 'language-fretboard';

/** A query a board can open: one line starting with `?`, the share link's own shape. */
const BOARD_QUERY = /^\?[A-Za-z0-9_=&%.#-]{1,300}$/;

function textOf(nodes: ElementContent[]): string {
  return nodes
    .map((n) => ('value' in n ? n.value : 'children' in n ? textOf(n.children) : ''))
    .join('');
}

/**
 * The board query of a ```fretboard block, or null when a `<pre>` is anything
 * else (tablature, code) or the block's text is not a board query — those
 * stay code blocks, so a typo shows up as text rather than vanishing.
 */
export function fretboardQuery(pre: Element | undefined): string | null {
  const code = pre?.children.find(
    (c): c is Element => c.type === 'element' && c.tagName === 'code'
  );
  const classes = code?.properties.className;
  if (!code || !Array.isArray(classes) || !classes.includes(FRETBOARD_BLOCK)) return null;
  const query = textOf(code.children).trim();
  return BOARD_QUERY.test(query) ? query : null;
}

/** Whether a chapter's Markdown holds a board block that opens `scaleKey` (whole key: `minor` ≠ `natural_minor`). */
export function chapterShowsScale(content: string, scaleKey: string): boolean {
  const key = scaleKey.replace(/[^a-z_]/g, '');
  const block = new RegExp(`\`\`\`fretboard\\s*\\n\\s*\\?[^\\n]*\\bscale=${key}(?:&|\\s|$)`, 'm');
  return key.length > 0 && block.test(content);
}
