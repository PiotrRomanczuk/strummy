import type { AIGenerationType } from '@/types/ai-generation';
import type { Tone } from '@/components/shared/ToneBadge';

/** DataList grid of the history: type, content, date, actions. */
export const AI_HISTORY_TEMPLATE = '170px 1fr 120px 210px';

type Translator = (key: string, values?: Record<string, string | number>) => string;

/** Convert literal \n sequences to real newlines */
export function normalizeNewlines(content: string): string {
  return content.replace(/\\n/g, '\n');
}

/** Strip markdown syntax and collapse whitespace into clean plaintext */
export function stripMarkdown(content: string): string {
  return normalizeNewlines(content)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
    .replace(/\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// Keys that hold codes, flags and ids rather than words a teacher reads.
const TECHNICAL_KEY = /^(id|role|status|confidence|submissionType|evidence|score)$|Id$|^is[A-Z]/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Readable string leaves of a JSON value, in document order. */
function textLeaves(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    const text = value.trim();
    if (text && !UUID.test(text)) out.push(text);
  } else if (Array.isArray(value)) {
    value.forEach((v) => textLeaves(v, out));
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, v]) => TECHNICAL_KEY.test(key) || textLeaves(v, out));
  }
  return out;
}

type DraftLike = {
  lessonTitle?: string | null;
  songs: { catalogTitle?: string | null; heardTitle?: string }[];
  assignment?: { title?: string } | null;
  notes?: { wentWell?: string[]; needsWork?: string[] };
};
const isDraft = (v: unknown): v is DraftLike =>
  !!v && typeof v === 'object' && 'lessonTitle' in v && Array.isArray((v as DraftLike).songs);

/** The lesson draft from a recording: its topic, songs, homework and notes. */
const draftLines = (d: DraftLike): unknown[] => [
  d.lessonTitle,
  ...d.songs.map((song) => song.catalogTitle ?? song.heardTitle),
  d.assignment?.title,
  ...(d.notes?.wentWell ?? []),
  ...(d.notes?.needsWork ?? []),
];

/**
 * Structured outputs (the lesson draft from a recording) are stored as JSON;
 * the history showed the braces and keys (#3757). Returns their readable
 * lines, or null when the output is not JSON.
 */
export function readableLines(content: string): string[] | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    const lines = textLeaves(isDraft(parsed) ? draftLines(parsed) : parsed);
    return lines.length > 0 ? [...new Set(lines)] : null;
  } catch {
    return null;
  }
}

export function truncateContent(content: string, maxLength = 120): string {
  if (!content) return '';
  const clean = stripMarkdown(readableLines(content)?.join(' · ') ?? content);
  if (clean.length <= maxLength) return clean;
  return clean.slice(0, maxLength).trimEnd() + '...';
}

export function getGenerationTypeColor(type: AIGenerationType): string {
  const colors: Record<AIGenerationType, string> = {
    lesson_notes: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
    assignment: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
    email_draft: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
    post_lesson_summary: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
    student_progress: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900 dark:text-cyan-300',
    admin_insights: 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-300',
    song_notes: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300',
    lesson_transcript_draft: 'bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-300',
    chat: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-300',
  };
  return colors[type];
}

/** Badge tone from the v2 palette (neutral / gold / green / blue) per generation type. */
export function getGenerationTone(type: AIGenerationType): Tone {
  const tones: Record<AIGenerationType, Tone> = {
    lesson_notes: 'neutral',
    assignment: 'gold',
    email_draft: 'success',
    post_lesson_summary: 'gold',
    student_progress: 'info',
    admin_insights: 'info',
    song_notes: 'neutral',
    lesson_transcript_draft: 'neutral',
    chat: 'neutral',
  };
  return tones[type];
}

// "just now" / "{n}m/h ago" stay terse (invariant units) in both locales;
// "day(s)" gets a manual singular/plural swap since Polish "dzień"/"dni" can't
// share one word. Mirrors formatRelative in notifications.helpers.ts. The
// exact calendar-date fallback (>= 7 days) intentionally keeps its runtime
// locale — see the hydration-mismatch note on toLocaleDateString('en-US', ...)
// in RepertoireRow.tsx.
export function formatRelativeDate(dateStr: string, t: Translator, locale = 'en'): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return t('historyTableTimeJustNow');
  if (diffMins < 60) return t('historyTableTimeMinutesAgo', { count: diffMins });

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return t('historyTableTimeHoursAgo', { count: diffHours });

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    const unit = diffDays === 1 ? t('historyTableTimeDaySingular') : t('historyTableTimeDayPlural');
    return t('historyTableTimeDaysAgo', { count: diffDays, unit });
  }

  const dateLocale = locale.startsWith('en') ? 'en-US' : locale;
  return date.toLocaleDateString(dateLocale, { month: 'short', day: 'numeric', year: 'numeric' });
}
