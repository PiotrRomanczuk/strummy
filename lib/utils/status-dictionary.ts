/**
 * One status-badge dictionary (design v2, option 1e).
 *
 * Five tones: neutral, info (planned), gold (in progress / needs attention),
 * ok (done), danger (problem). `outline` is the "gone / closed" look: neutral
 * tone without fill, with a hairline ring.
 *
 * Keys are the database enum values (`Constants.public.Enums`); a unit test
 * walks every enum and fails on a value without an entry here.
 */
export type StatusTone = 'neutral' | 'info' | 'gold' | 'ok' | 'danger';

export interface StatusEntry {
  tone: StatusTone;
  /** Transparent fill + ring instead of a tinted fill (closed / cancelled). */
  outline?: boolean;
  /** Hide the leading dot. */
  noDot?: boolean;
}

export type StatusGroup =
  | 'lesson'
  | 'lessonDerived'
  | 'assignment'
  | 'songProgress'
  | 'purchase'
  | 'student'
  | 'studentPipeline'
  | 'health'
  | 'songRequest';

const n: StatusEntry = { tone: 'neutral' };
const info: StatusEntry = { tone: 'info' };
const gold: StatusEntry = { tone: 'gold' };
const ok: StatusEntry = { tone: 'ok' };
const danger: StatusEntry = { tone: 'danger' };
const out: StatusEntry = { tone: 'neutral', outline: true };

export const STATUS_DICTIONARY: Record<StatusGroup, Record<string, StatusEntry>> = {
  // enum lesson_status
  lesson: { SCHEDULED: info, IN_PROGRESS: gold, COMPLETED: ok, CANCELLED: n },
  // derived: scheduled in the past / waiting for the other side
  lessonDerived: { overdue: gold, awaiting_confirmation: out },
  // enum assignment_status
  assignment: { not_started: n, in_progress: gold, completed: ok, overdue: danger, cancelled: out },
  // enums song_progress_status + lesson_song_status (superset: slow_tempo)
  songProgress: {
    to_learn: n,
    started: info,
    remembered: info,
    slow_tempo: gold,
    with_author: gold,
    mastered: ok,
  },
  // package_purchases.status (text, check constraint); `disabled` = package switched off
  purchase: { pending: gold, paid: ok, cancelled: out, disabled: { ...out, noDot: true } },
  // enum student_status + derived account states (is_shadow, invite sent)
  student: { active: ok, archived: out, shadow: gold, invited: info },
  // enum student_pipeline_status (not in 1e: tones chosen by analogy)
  studentPipeline: { lead: info, trial: info, active: ok, inactive: out, churned: out },
  // HealthStatus in lib/services/student-health.helpers.ts
  health: { on_track: ok, watch: gold, at_risk: danger },
  // song_requests.status (text, check constraint)
  songRequest: { pending: gold, approved: ok, rejected: out },
};

const FALLBACK: StatusEntry = n;

/** Entry for a status; an unknown value is neutral (never throws). */
export function getStatusEntry(group: StatusGroup, status: string): StatusEntry {
  return STATUS_DICTIONARY[group]?.[status] ?? FALLBACK;
}

// Gold text on light: #8a6410 (dark #ffd183) → text-gold-ink after #1322.
export const STATUS_TONE_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-[#efe7d6] text-[#4a4037] dark:bg-[#2a2a2a] dark:text-[#d5c4ad]',
  info: 'bg-[#e4ebf1] text-[#3d5a73] dark:bg-[#1c2a33] dark:text-[#a9cfe6]',
  gold: 'bg-[#fbf1d3] text-[#8a6410] dark:bg-[#33302a] dark:text-[#ffd183]',
  ok: 'bg-[#e5f0e7] text-[#3f7a4f] dark:bg-[#1c2e22] dark:text-[#8fd3a2]',
  danger: 'bg-[#f8e6e2] text-[#b84a3a] dark:bg-[#3b201c] dark:text-[#ffb4ab]',
};

const OUTLINE_CLASSES =
  'bg-transparent dark:bg-transparent ring-1 ring-inset ring-[#e6dccb] dark:ring-[#3d362b]';

/** Tailwind classes (fill + text, or outline) for an entry. */
export function getStatusEntryClasses(entry: StatusEntry): string {
  const base = STATUS_TONE_CLASSES[entry.tone];
  return entry.outline ? `${base} ${OUTLINE_CLASSES}` : base;
}
