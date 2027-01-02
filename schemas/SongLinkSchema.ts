import * as z from 'zod';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

/** A link to one YouTube video: `watch?v=…`, `youtu.be/…` or `/shorts/…`; never a search or a channel. */
export const isYoutubeVideoUrl = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || !YOUTUBE_HOSTS.has(url.hostname)) return false;
  if (url.hostname === 'youtu.be') return url.pathname.length > 1;
  if (url.pathname === '/watch') return Boolean(url.searchParams.get('v'));
  return /^\/(shorts|live)\/[\w-]+/.test(url.pathname);
};

/**
 * Categories for catalog entries that have no reference recording — an exercise, a strumming drill, a
 * tune the teacher writes out themselves. `songs.category` is free text, so these are ordinary values:
 * they show up as tabs on the songs list and take the entry out of the missing-links queue.
 */
export const NO_RECORDING_CATEGORIES = { exercise: 'Ćwiczenia', other: 'Inne' } as const;
export type NoRecordingKind = keyof typeof NO_RECORDING_CATEGORIES;

/** PostgREST `or` filter: leaves those entries out, and keeps the ones without a category. */
export const MAY_HAVE_RECORDING = `category.is.null,category.not.in.(${Object.values(NO_RECORDING_CATEGORIES).join(',')})`;

export const SongYoutubeLinkSchema = z.object({
  songId: z.string().uuid(),
  url: z.string().trim().max(300).refine(isYoutubeVideoUrl, { message: 'invalidYoutubeLink' }),
});

export const SongNoRecordingSchema = z.object({
  songId: z.string().uuid(),
  kind: z.enum(['exercise', 'other']),
});

/** Paging for the missing-links queue. Without arguments: the first page of the largest size. */
export const SONG_LINK_PAGE_MAX = 200;
export const SongLinkPageSchema = z
  .object({
    limit: z.number().int().min(1).max(SONG_LINK_PAGE_MAX).default(SONG_LINK_PAGE_MAX),
    offset: z.number().int().min(0).default(0),
  })
  .default({ limit: SONG_LINK_PAGE_MAX, offset: 0 });
export type SongLinkPage = z.input<typeof SongLinkPageSchema>;

/**
 * Undo of one queue action: put `restore` back into `field`, but only while the
 * field still holds `expected` (what the action wrote), so a later edit is kept.
 */
export const SongLinkUndoSchema = z.discriminatedUnion('field', [
  z.object({
    songId: z.string().uuid(),
    field: z.literal('youtube_url'),
    expected: z.string().max(300),
    restore: z
      .string()
      .max(300)
      .refine((value) => value === '' || isYoutubeVideoUrl(value))
      .nullable(),
  }),
  z.object({
    songId: z.string().uuid(),
    field: z.literal('category'),
    expected: z.enum([NO_RECORDING_CATEGORIES.exercise, NO_RECORDING_CATEGORIES.other]),
    restore: z.string().max(100).nullable(),
  }),
]);
export type SongLinkUndo = z.infer<typeof SongLinkUndoSchema>;
