/** Chapter states of a theory course for one student, and the teacher's summary of them. */

import type {
  TheoryOutlineRow as OutlineRow,
  TheoryProgressRow as ProgressRow,
} from '@/lib/services/theory-progress';

export type { OutlineRow, ProgressRow };

/** done: finished · open: opened in order or by the teacher · new: added or moved before the student's position · locked. */
export type ChapterState = 'done' | 'open' | 'new' | 'locked';

export interface OutlineChapter {
  id: string;
  title: string;
  excerpt: string | null;
  sort_order: number;
  state: ChapterState;
}

/** Rows of the outline function as chapters with a state, in course order. */
export function toOutline(rows: OutlineRow[]): OutlineChapter[] {
  const sorted = [...rows].sort((a, b) => a.sort_order - b.sort_order);
  const lastWithRow = sorted.reduce((last, row, i) => (row.has_row ? i : last), -1);
  return sorted.map((row, i) => ({
    id: row.lesson_id,
    title: row.title,
    excerpt: row.excerpt,
    sort_order: row.sort_order,
    state: stateOf(row, i < lastWithRow),
  }));
}

function stateOf(row: OutlineRow, isBeforeOpened: boolean): ChapterState {
  if (row.completed_at) return 'done';
  if (!row.is_open) return 'locked';
  // Open without a row of its own, before a chapter the student already opened:
  // the teacher added or moved it there.
  return !row.has_row && isBeforeOpened ? 'new' : 'open';
}

export const countDone = (outline: OutlineChapter[]) =>
  outline.filter((c) => c.state === 'done').length;

/** Where the student carries on: the first open chapter not finished yet, else the last readable one. */
export function resumeChapter(outline: OutlineChapter[]): OutlineChapter | null {
  return (
    outline.find((c) => c.state === 'open') ??
    outline.find((c) => c.state === 'new') ??
    [...outline].reverse().find((c) => c.state !== 'locked') ??
    null
  );
}

export interface StudentProgress {
  done: number;
  total: number;
  /** 1-based position of the furthest chapter the student has open. */
  openUpTo: number;
  /** Chapters the teacher opened ahead of the order. */
  openedByTeacher: number;
  canUnlock: boolean;
}

interface LessonRef {
  id: string;
  sort_order: number;
  is_published: boolean;
}

/** A student with access and no rows yet: the first chapter is open. */
export function emptyProgress(total: number): StudentProgress {
  return { done: 0, total, openUpTo: Math.min(1, total), openedByTeacher: 0, canUnlock: total > 1 };
}

/** Per student: finished chapters, how far the course is open, what the teacher opened. */
export function summariseProgress(
  lessons: LessonRef[],
  rows: ProgressRow[]
): Map<string, StudentProgress> {
  const published = lessons
    .filter((l) => l.is_published)
    .sort((a, b) => a.sort_order - b.sort_order);
  const position = new Map(published.map((l, i) => [l.id, i + 1]));
  const total = published.length;
  const summary = new Map<string, StudentProgress>();

  for (const row of rows) {
    const at = position.get(row.lesson_id);
    if (!at) continue;
    const s = summary.get(row.profile_id) ?? emptyProgress(total);
    if (row.completed_at) s.done += 1;
    if (row.opened_by) s.openedByTeacher += 1;
    s.openUpTo = Math.max(s.openUpTo, at);
    s.canUnlock = s.openUpTo < total;
    summary.set(row.profile_id, s);
  }
  return summary;
}
