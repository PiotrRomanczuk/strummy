/**
 * Tailwind class strings shared by the song form controls (design v2, 2a).
 * They mirror the `Input` primitive so a native control (select, chip strip)
 * looks the same as the shadcn ones.
 */

const focusRing =
  'outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25';

/** Native `<select>`: same box as `Input`. */
export const songSelectClass = `h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3.5 text-base md:text-sm aria-invalid:border-destructive ${focusRing}`;

/** The bordered strip that holds chips (chords) or beats (strumming). */
export const songChipBoxClass = `flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-background px-3 py-1.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/25`;

/** One level in the four-way segmented control. */
export const songSegmentClass = (isActive: boolean): string =>
  `min-h-11 min-w-0 cursor-pointer truncate rounded-lg border px-2 text-xs transition-colors ${focusRing} ${
    isActive
      ? 'border-foreground bg-foreground font-medium text-background dark:border-primary dark:bg-primary dark:text-primary-foreground'
      : 'border-input bg-background text-muted-foreground hover:bg-accent'
  }`;

/** Dashed tile and bare text button used by the cover and import widgets. */
export const songDashedTileClass =
  'flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] border-dashed border-input text-[11px] text-muted-foreground hover:bg-accent';
