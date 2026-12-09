const numberOrNull = (value: FormDataEntryValue | null): number | null => {
  if (value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const textOrNull = (value: FormDataEntryValue | null): string | null =>
  String(value ?? '').trim() || null;

const TEXT_FIELDS = [
  'chords',
  'strumming_pattern',
  'notes',
  'lyrics_with_chords',
  'tab_notation',
  'category',
  'youtube_url',
  'spotify_link_url',
  'ultimate_guitar_link',
  'tiktok_short_url',
  'cover_image_url',
] as const;

const NUMBER_FIELDS = ['capo_fret', 'tempo', 'time_signature', 'release_year'] as const;

/**
 * Reads the song form's fields from FormData into the raw shape the song
 * schemas validate. Shared by the create and the edit action.
 */
export function readSongFormData(formData: FormData): Record<string, unknown> {
  const raw: Record<string, unknown> = {
    title: String(formData.get('title') ?? '').trim(),
    author: String(formData.get('author') ?? '').trim(),
    level: String(formData.get('level') ?? ''),
    key: String(formData.get('key') ?? '') || null,
  };
  for (const field of NUMBER_FIELDS) raw[field] = numberOrNull(formData.get(field));
  for (const field of TEXT_FIELDS) raw[field] = textOrNull(formData.get(field));
  return raw;
}
