/** `Assignments.*` key per submission type — the create form already uses these. */
export const SUBMISSION_TYPE_KEYS: Record<string, string> = {
  self_report: 'submissionTypeSelfReport',
  audio: 'submissionTypeAudioRecording',
  video: 'submissionTypeVideo',
  note: 'submissionTypeNote',
};

/** "9 grudnia 2026" / "December 9, 2026" — long date, no weekday. */
export const formatLongDate = (iso: string | null, locale: string): string => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(locale.startsWith('en') ? 'en-US' : locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

/** Eyebrow label shared by the detail cards (design v2 `.eb`). */
export const EYEBROW_CLASS =
  'font-mono text-[11px] font-medium uppercase tracking-[.14em] text-muted-foreground';
