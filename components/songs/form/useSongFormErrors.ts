'use client';

import { useTranslations } from 'next-intl';

import type { SongFormErrors } from '@/schemas/SongFormSchema';

/**
 * The song actions return codes; this turns each one into the
 * `Songs.formErrors.<code>` sentence for the fields and the form banner.
 */
export function useSongFormErrors(errors: SongFormErrors | undefined): Record<string, string> {
  const t = useTranslations('Songs.formErrors');
  const text: Record<string, string> = {};
  for (const [field, code] of Object.entries(errors ?? {})) {
    if (code) text[field] = t(code);
  }
  return text;
}
