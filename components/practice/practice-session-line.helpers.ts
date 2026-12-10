import { durationParts, sessionWhen } from './practice-format.helpers';

type Translate = (key: string, values?: Record<string, string | number>) => string;

type SessionLike = {
  created_at: string;
  duration_minutes: number;
  bpm_practiced: number | null;
};

/** "dziś, 18:02" / "5 gru, 19:30". */
export const whenLabel = (iso: string, locale: string, t: Translate, now?: Date): string => {
  const { isToday, date, time } = sessionWhen(iso, locale, now);
  return isToday ? t('whenToday', { time }) : t('whenDate', { date, time });
};

/** The mono line of a history row: "dziś, 18:02 · 15 min · 80 BPM" (BPM only when logged). */
export const sessionLine = (
  session: SessionLike,
  locale: string,
  t: Translate,
  now?: Date
): string => {
  const { key, values } = durationParts(session.duration_minutes);
  return [
    whenLabel(session.created_at, locale, t, now),
    t(key, values),
    session.bpm_practiced != null ? `${session.bpm_practiced} BPM` : null,
  ]
    .filter(Boolean)
    .join(' · ');
};
