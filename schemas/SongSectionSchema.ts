import * as z from 'zod';

/** Section kinds allowed by `song_sections_section_type_check`. */
export const SONG_SECTION_TYPES = [
  'intro',
  'verse',
  'pre-chorus',
  'chorus',
  'bridge',
  'solo',
  'interlude',
  'outro',
] as const;

const optionalText = z
  .string()
  .max(10_000)
  .nullish()
  .transform((v) => (v && v.trim() ? v : null));

/** A section saved from the song page editor (`saveSongSection`). No `id` = a new section. */
export const SongSectionInputSchema = z.object({
  id: z.string().uuid().optional(),
  song_id: z.string().uuid(),
  section_type: z.enum(SONG_SECTION_TYPES),
  section_number: z
    .number()
    .int()
    .min(1)
    .max(99)
    .nullish()
    .transform((v) => v ?? 1),
  order_position: z.number().int().min(0).max(999),
  chords: z.array(z.string().min(1).max(32)).max(64).default([]),
  lyrics: optionalText,
  tab_notation: optionalText,
  notes: optionalText,
});

export type SongSectionInput = z.input<typeof SongSectionInputSchema>;

export const DeleteSongSectionSchema = z.object({
  id: z.string().uuid(),
  song_id: z.string().uuid(),
});
