import { computeChapterPosition, type ChapterListItem } from './chapter-reader.helpers';

const ch = (id: string, order: number, published = true): ChapterListItem => ({
  id,
  title: `T-${id}`,
  is_published: published,
  sort_order: order,
});

const list = [ch('c', 3), ch('a', 1), ch('b', 2, false), ch('d', 4)];

describe('computeChapterPosition', () => {
  it('counts every chapter for staff, in sort order', () => {
    const r = computeChapterPosition(list, 'b', true);
    expect(r).toMatchObject({ isFound: true, position: 2, total: 4, percent: 50, isLast: false });
    expect(r.prev?.id).toBe('a');
    expect(r.next?.id).toBe('c');
  });

  it('skips drafts for a student in count and neighbours', () => {
    const r = computeChapterPosition(list, 'c', false);
    expect(r).toMatchObject({ position: 2, total: 3 });
    expect(r.prev?.id).toBe('a');
    expect(r.next?.id).toBe('d');
  });

  it('does not find a draft for a student', () => {
    expect(computeChapterPosition(list, 'b', false).isFound).toBe(false);
  });

  it('marks the last chapter with no next', () => {
    const r = computeChapterPosition(list, 'd', false);
    expect(r).toMatchObject({ isLast: true, next: null, percent: 100 });
  });

  it('handles the first chapter and a single chapter', () => {
    expect(computeChapterPosition(list, 'a', true).prev).toBeNull();
    const only = computeChapterPosition([ch('x', 1)], 'x', false);
    expect(only).toMatchObject({ position: 1, total: 1, isLast: true, prev: null, next: null });
  });

  it('is not found for an unknown id or an empty list', () => {
    expect(computeChapterPosition([], 'a', true)).toMatchObject({ isFound: false, total: 0 });
    expect(computeChapterPosition(list, 'zzz', true).isFound).toBe(false);
  });
});
