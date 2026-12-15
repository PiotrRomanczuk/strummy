/** SVG classes of ChordDiagram. `strummy` uses only Strummy tokens (quiz round); `default` keeps the shadcn ones other screens use. */
export const DIAGRAM_TOKENS = {
  default: {
    name: 'text-foreground',
    solid: 'fill-foreground',
    onSolid: 'fill-background',
    ring: 'fill-none stroke-foreground',
    fretLine: 'stroke-muted-foreground/60',
    stringLine: 'stroke-muted-foreground/70',
    muted: 'fill-muted-foreground',
    mutedStroke: 'stroke-muted-foreground',
  },
  strummy: {
    name: 'text-[var(--ink)]',
    solid: 'fill-[var(--ink)]',
    onSolid: 'fill-[var(--paper)]',
    ring: 'fill-none stroke-[var(--ink)]',
    fretLine: 'stroke-[var(--ink-4)]/60',
    stringLine: 'stroke-[var(--ink-4)]/70',
    muted: 'fill-[var(--ink-4)]',
    mutedStroke: 'stroke-[var(--ink-4)]',
  },
} as const;

export type DiagramTokens = keyof typeof DIAGRAM_TOKENS;
