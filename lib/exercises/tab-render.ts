import type { Bar, TabNote } from './exercise.types';

/** Line labels, top line first (high e down to low E). */
export const TAB_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'] as const;

/** Longest line before the tab continues in a new six-line system. */
export const MAX_TAB_WIDTH = 64;

function assertPlayable({ string, fret }: TabNote): void {
  if (!Number.isInteger(string) || string < 0 || string >= TAB_LABELS.length) {
    throw new Error(`Invalid string: ${string}`);
  }
  if (!Number.isInteger(fret) || fret < 0) throw new Error(`Invalid fret: ${fret}`);
}

/** Appends one time-column to all lines; a link replaces the dash before its note. */
function addColumn(lines: string[], note: TabNote): string[] {
  assertPlayable(note);
  const text = String(note.fret);
  const noteLine = TAB_LABELS.length - 1 - note.string;
  return lines.map((line, i) => {
    if (i !== noteLine) return `${line}${'-'.repeat(text.length)}-`;
    const before = note.link ? `${line.slice(0, -1)}${note.link}` : line;
    return `${before}${text}-`;
  });
}

/** One bar as six segments, each ending with the bar line. */
function renderBar(bar: Bar): string[] {
  if (bar.length === 0) throw new Error('Empty bar');
  const start: string[] = TAB_LABELS.map(() => '-');
  return bar.reduce(addColumn, start).map((line) => `${line}|`);
}

/**
 * Renders bars as a text tab. A bar is never split: when the next one would
 * make a line longer than MAX_TAB_WIDTH, a new system starts after a blank line.
 */
export function renderTab(bars: readonly Bar[]): string {
  const systems: string[][] = [];
  let current: string[] | null = null;
  for (const bar of bars) {
    const segments = renderBar(bar);
    if (current && current[0].length + segments[0].length <= MAX_TAB_WIDTH) {
      current = current.map((line, i) => line + segments[i]);
      systems[systems.length - 1] = current;
    } else {
      current = TAB_LABELS.map((label, i) => `${label}|${segments[i]}`);
      systems.push(current);
    }
  }
  return systems.map((lines) => lines.join('\n')).join('\n\n');
}
