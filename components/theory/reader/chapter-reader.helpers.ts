import type { ChapterNav } from '../theory.types';

export interface ChapterListItem {
  id: string;
  title: string;
  is_published: boolean;
  sort_order: number;
}

export interface ChapterPosition {
  /** False when the chapter is not in the list the user may see (unknown, or a draft for a student). */
  isFound: boolean;
  /** 1-based position among the visible chapters; 0 when not found. */
  position: number;
  total: number;
  prev: ChapterNav | null;
  next: ChapterNav | null;
  isLast: boolean;
  /** Position in the course as 0-100 (not reading progress). */
  percent: number;
}

/** Chapters a user may see: staff get drafts too, students only published ones. */
export function visibleChapters<T extends ChapterListItem>(
  chapters: T[],
  canSeeDrafts: boolean
): T[] {
  return chapters
    .filter((c) => canSeeDrafts || c.is_published)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** "Chapter N of M" and the neighbours, from the chapters visible to the user. */
export function computeChapterPosition(
  chapters: ChapterListItem[],
  currentId: string,
  canSeeDrafts: boolean
): ChapterPosition {
  const list = visibleChapters(chapters, canSeeDrafts);
  const idx = list.findIndex((c) => c.id === currentId);
  if (idx === -1) {
    return {
      isFound: false,
      position: 0,
      total: list.length,
      prev: null,
      next: null,
      isLast: false,
      percent: 0,
    };
  }
  const nav = (c: ChapterListItem | undefined): ChapterNav | null =>
    c ? { id: c.id, title: c.title } : null;
  return {
    isFound: true,
    position: idx + 1,
    total: list.length,
    prev: nav(list[idx - 1]),
    next: nav(list[idx + 1]),
    isLast: idx === list.length - 1,
    percent: Math.round(((idx + 1) / list.length) * 100),
  };
}
