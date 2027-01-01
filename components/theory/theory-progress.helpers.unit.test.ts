import {
  countDone,
  emptyProgress,
  resumeChapter,
  summariseProgress,
  toOutline,
  type OutlineRow,
} from './theory-progress.helpers';

const row = (
  n: number,
  state: { open?: boolean; row?: boolean; done?: boolean } = {}
): OutlineRow => ({
  lesson_id: `l-${n}`,
  title: `Chapter ${n}`,
  excerpt: null,
  sort_order: n * 10,
  is_open: state.open ?? false,
  has_row: state.row ?? false,
  completed_at: state.done ? '2026-12-21T10:00:00Z' : null,
});

describe('toOutline', () => {
  it('orders chapters and gives a fresh course one open chapter', () => {
    const outline = toOutline([row(3), row(1, { open: true }), row(2)]);
    expect(outline.map((c) => c.id)).toEqual(['l-1', 'l-2', 'l-3']);
    expect(outline.map((c) => c.state)).toEqual(['open', 'locked', 'locked']);
  });

  it('marks finished chapters and the one in progress', () => {
    const outline = toOutline([
      row(1, { open: true, row: true, done: true }),
      row(2, { open: true, row: true }),
      row(3),
    ]);
    expect(outline.map((c) => c.state)).toEqual(['done', 'open', 'locked']);
    expect(countDone(outline)).toBe(1);
  });

  it('calls a chapter new when it is open without a row before an opened chapter', () => {
    const outline = toOutline([
      row(1, { open: true, row: true, done: true }),
      row(2, { open: true }),
      row(3, { open: true, row: true }),
    ]);
    expect(outline.map((c) => c.state)).toEqual(['done', 'new', 'open']);
  });
});

describe('resumeChapter', () => {
  it('is the first open chapter not finished yet', () => {
    const outline = toOutline([
      row(1, { open: true, row: true, done: true }),
      row(2, { open: true }),
      row(3, { open: true, row: true }),
      row(4),
    ]);
    expect(resumeChapter(outline)?.id).toBe('l-3');
  });

  it('falls back to a new chapter, then to the last readable one, never to a locked one', () => {
    const done = { open: true, row: true, done: true };
    expect(resumeChapter(toOutline([row(1, { open: true }), row(2, done)]))?.id).toBe('l-1');
    expect(resumeChapter(toOutline([row(1, done), row(2, done), row(3)]))?.id).toBe('l-2');
    expect(resumeChapter([])).toBeNull();
  });
});

describe('summariseProgress', () => {
  const lessons = [1, 2, 3, 4].map((n) => ({
    id: `l-${n}`,
    sort_order: n * 10,
    is_published: n !== 4,
  }));
  const progress = (lesson: number, profile: string, over: object = {}) => ({
    lesson_id: `l-${lesson}`,
    profile_id: profile,
    opened_by: null,
    completed_at: null,
    ...over,
  });

  it('counts finished chapters, how far the course is open and what the teacher opened', () => {
    const summary = summariseProgress(lessons, [
      progress(1, 'anna', { completed_at: '2026-12-20' }),
      progress(2, 'anna'),
      progress(3, 'ola', { opened_by: 'teacher' }),
    ]);
    expect(summary.get('anna')).toEqual({
      done: 1,
      total: 3,
      openUpTo: 2,
      openedByTeacher: 0,
      canUnlock: true,
    });
    expect(summary.get('ola')).toMatchObject({ openUpTo: 3, openedByTeacher: 1, canUnlock: false });
  });

  it('ignores drafts and gives a student without rows the first chapter', () => {
    expect(summariseProgress(lessons, [progress(4, 'anna')]).get('anna')).toBeUndefined();
    expect(emptyProgress(3)).toMatchObject({ done: 0, openUpTo: 1, canUnlock: true });
    expect(emptyProgress(0)).toMatchObject({ openUpTo: 0, canUnlock: false });
  });
});
