import { STAGE_LABEL_KEYS, type StageKey } from '@/components/songs/SongPrimitives';

/**
 * Explicit locale: a bare toLocaleDateString() follows the runtime's own, so
 * the server rendered "14.07.2026" and the browser "14/07/2026" — a hydration
 * mismatch on every row. The locale is the app locale from next-intl, identical
 * on server and client. Polish gives "5 gru 2026".
 */
export const formatRepertoireDate = (iso: string, locale: string): string =>
  new Date(iso).toLocaleDateString(locale.startsWith('en') ? 'en-US' : locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Values from the database that are not a known stage are shown raw. */
export const isStageKey = (status: string): status is StageKey =>
  Object.prototype.hasOwnProperty.call(STAGE_LABEL_KEYS, status);

/** "autor · data" line shown under the title on phones; empty parts are dropped. */
export const buildMobileMeta = (author: string | null, lastPracticed: string | null): string =>
  [author, lastPracticed].filter(Boolean).join(' · ');
