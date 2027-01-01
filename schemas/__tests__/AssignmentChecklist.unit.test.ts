import {
  ChecklistItemSchema,
  ChecklistSchema,
  applyChecklistToggle,
  checklistProgress,
  sanitizeChecklist,
  type ChecklistItem,
} from '@/schemas/AssignmentSchema';

describe('ChecklistItemSchema', () => {
  it('accepts a valid item and defaults done to false', () => {
    const parsed = ChecklistItemSchema.parse({ id: 'x', text: 'Learn intro' });
    expect(parsed).toEqual({ id: 'x', text: 'Learn intro', done: false });
  });

  it('rejects empty text and empty id', () => {
    expect(ChecklistItemSchema.safeParse({ id: 'x', text: '' }).success).toBe(false);
    expect(ChecklistItemSchema.safeParse({ id: '', text: 'ok' }).success).toBe(false);
  });

  it('accepts a uuid song_id', () => {
    const song_id = '123e4567-e89b-42d3-a456-426614174000';
    expect(ChecklistItemSchema.parse({ id: 'x', text: 'Ex', song_id }).song_id).toBe(song_id);
  });

  it.each([null, 'nope', 42])('reads a song_id of %p as no link, not as a bad item', (bad) => {
    const parsed = ChecklistItemSchema.parse({ id: 'x', text: 'Ex', song_id: bad });
    expect(parsed.song_id).toBeUndefined();
    expect(parsed.text).toBe('Ex');
  });

  it('keeps the rest of the list when one item has a bad song_id', () => {
    const list = ChecklistSchema.parse([
      { id: 'a', text: 'One', done: true, song_id: null },
      { id: 'b', text: 'Two', done: false },
    ]);
    expect(list.map((i) => i.text)).toEqual(['One', 'Two']);
    expect(JSON.parse(JSON.stringify(list))[0]).toEqual({ id: 'a', text: 'One', done: true });
  });

  it('keeps song_id absent when not given', () => {
    expect('song_id' in ChecklistItemSchema.parse({ id: 'x', text: 'Ex' })).toBe(false);
  });

  it('keeps song_id through sanitizeChecklist and applyChecklistToggle', () => {
    const song_id = '123e4567-e89b-42d3-a456-426614174000';
    const items: ChecklistItem[] = [{ id: 'x', text: ' Ex ', done: false, song_id }];
    expect(sanitizeChecklist(items)[0]).toEqual({ id: 'x', text: 'Ex', done: false, song_id });
    expect(applyChecklistToggle(items, 'x', true)[0]).toEqual({
      id: 'x',
      text: ' Ex ',
      done: true,
      song_id,
    });
  });

  it('rejects text over 200 chars', () => {
    expect(ChecklistItemSchema.safeParse({ id: 'x', text: 'a'.repeat(201) }).success).toBe(false);
  });
});

describe('ChecklistSchema', () => {
  it('defaults to an empty array', () => {
    expect(ChecklistSchema.parse(undefined)).toEqual([]);
  });

  it('rejects more than 20 items', () => {
    const items = Array.from({ length: 21 }, (_, i) => ({
      id: `${i}`,
      text: `t${i}`,
      done: false,
    }));
    expect(ChecklistSchema.safeParse(items).success).toBe(false);
  });

  it('accepts exactly 20 items', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      id: `${i}`,
      text: `t${i}`,
      done: false,
    }));
    expect(ChecklistSchema.safeParse(items).success).toBe(true);
  });
});

describe('checklistProgress', () => {
  const items: ChecklistItem[] = [
    { id: 'a', text: 'one', done: true },
    { id: 'b', text: 'two', done: false },
    { id: 'c', text: 'three', done: false },
  ];

  it('computes done / total / pct', () => {
    expect(checklistProgress(items)).toEqual({ done: 1, total: 3, pct: 1 / 3 });
  });

  it('is 0 for an empty checklist', () => {
    expect(checklistProgress([])).toEqual({ done: 0, total: 0, pct: 0 });
  });
});
