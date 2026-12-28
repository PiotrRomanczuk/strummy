import { z } from 'zod';

import {
  DifficultyLevelEnum,
  LYRICS_MAX_LENGTH,
  MusicKeyEnum,
  TEMPO_MAX,
  TEMPO_MIN,
  URLField,
} from './CommonSchema';

/**
 * Error codes the song create/edit actions return instead of English sentences.
 * The form maps each one to `Songs.formErrors.<code>` (next-intl).
 */
export const SONG_FORM_ERROR_CODES = [
  'title_required',
  'author_required',
  'level_required',
  'url_invalid',
  'duplicate',
  'save_failed',
  'forbidden',
  'demo_blocked',
  'invalid',
] as const;

export type SongFormErrorCode = (typeof SONG_FORM_ERROR_CODES)[number];

/** Fields shared by the create and the edit form. */
export const SongFieldsSchema = z.object({
  title: z.string().min(1, 'title_required').max(200),
  author: z.string().min(1, 'author_required').max(100),
  // No preselected level, so a missing one needs its own code.
  level: z.enum(DifficultyLevelEnum.options, { error: 'level_required' }),
  // Optional: "don't know" is stored as null, never as a guessed "C".
  key: MusicKeyEnum.nullable(),
  capo_fret: z.number().int().min(0).max(20).nullable(),
  tempo: z.number().int().min(TEMPO_MIN).max(TEMPO_MAX).nullable(),
  time_signature: z.number().int().min(1).max(16).nullable(),
  release_year: z.number().int().min(1500).max(2100).nullable(),
  chords: z.string().max(500).nullable(),
  strumming_pattern: z.string().max(100).nullable(),
  notes: z.string().max(4000).nullable(),
  lyrics_with_chords: z.string().max(LYRICS_MAX_LENGTH).nullable(),
  tab_notation: z.string().max(LYRICS_MAX_LENGTH).nullable(),
  category: z.string().max(50).nullable(),
  youtube_url: URLField.nullable(),
  spotify_link_url: URLField.nullable(),
  ultimate_guitar_link: URLField.nullable(),
  tiktok_short_url: URLField.nullable(),
  cover_image_url: URLField.nullable(),
});

export const SongCreateSchema = SongFieldsSchema.extend({ is_draft: z.boolean() });
export const SongEditSchema = SongFieldsSchema.extend({
  id: z.string().uuid(),
  is_draft: z.boolean(),
});

export type SongFieldKey = keyof z.infer<typeof SongCreateSchema> | 'id';

/** Field → code, plus `_form` for errors that belong to the whole form. */
export type SongFormErrors = Partial<Record<SongFieldKey | '_form', SongFormErrorCode>>;

export type SongFormState = { errors?: SongFormErrors };

const URL_FIELDS = new Set<string>([
  'youtube_url',
  'spotify_link_url',
  'ultimate_guitar_link',
  'tiktok_short_url',
  'cover_image_url',
]);

const isCode = (value: string): value is SongFormErrorCode =>
  (SONG_FORM_ERROR_CODES as readonly string[]).includes(value);

/** Turns Zod issues into one code per field (first issue wins). */
export function songIssuesToErrors(issues: z.ZodError['issues']): SongFormErrors {
  const errors: SongFormErrors = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key !== 'string' || errors[key as SongFieldKey]) continue;
    const code: SongFormErrorCode = isCode(issue.message)
      ? issue.message
      : URL_FIELDS.has(key)
        ? 'url_invalid'
        : 'invalid';
    errors[key as SongFieldKey] = code;
  }
  return errors;
}
