import { emptyAssignmentCounts, type AssignmentListParams } from './assignment-list-params';
import {
  eqFiltersFor,
  escapeLike,
  ordersFor,
  pageWindow,
  searchPatternFor,
  statusesFor,
  totalFor,
} from './assignment-list-query';

const base: AssignmentListParams = { dir: 'asc', page: 1 };

describe('statusesFor', () => {
  it('covers every status without a tab', () => {
    expect(statusesFor(base)).toEqual([
      'not_started',
      'in_progress',
      'completed',
      'overdue',
      'cancelled',
    ]);
  });

  it('narrows to the tab group and then to one status', () => {
    expect(statusesFor({ ...base, tab: 'open' })).toEqual([
      'not_started',
      'in_progress',
      'overdue',
    ]);
    expect(statusesFor({ ...base, tab: 'open', status: 'overdue' })).toEqual(['overdue']);
    expect(statusesFor({ ...base, tab: 'completed', status: 'overdue' })).toEqual([]);
  });
});

describe('totalFor', () => {
  it('sums the counts of the given statuses', () => {
    const counts = { ...emptyAssignmentCounts(), overdue: 2, in_progress: 3, completed: 7 };
    expect(totalFor(counts, ['overdue', 'in_progress'])).toBe(5);
    expect(totalFor(counts, [])).toBe(0);
  });
});

describe('pageWindow', () => {
  it('returns the 50-row range of the page', () => {
    expect(pageWindow(2, 120)).toEqual({ page: 2, totalPages: 3, from: 50, to: 99 });
  });

  it('clamps a page past the end and fixes nonsense input', () => {
    expect(pageWindow(9, 120).page).toBe(3);
    expect(pageWindow(Number.NaN, 120).page).toBe(1);
    expect(pageWindow(0, 0)).toEqual({ page: 1, totalPages: 1, from: 0, to: 49 });
  });
});

describe('ordersFor', () => {
  it('defaults to needs-attention ordering with a stable tail', () => {
    expect(ordersFor(base).map((o) => o.column)).toEqual([
      'attention_rank',
      'due_date',
      'created_at',
      'id',
    ]);
  });

  it('sorts status by rank and keeps undated rows last when ascending', () => {
    expect(ordersFor({ ...base, sort: 'status', dir: 'desc' })[0]).toEqual({
      column: 'status_rank',
      ascending: false,
    });
    expect(ordersFor({ ...base, sort: 'due_date' })[0]).toEqual({
      column: 'due_date',
      ascending: true,
      nullsFirst: false,
    });
    expect(ordersFor({ ...base, sort: 'due_date', dir: 'desc' })[0].nullsFirst).toBe(true);
    expect(ordersFor({ ...base, sort: 'title' })[0]).toEqual({ column: 'title', ascending: true });
  });
});

describe('eqFiltersFor', () => {
  it('scopes by role and lets only staff narrow to one student', () => {
    expect(eqFiltersFor('p1', 'student', { ...base, studentId: 'x' })).toEqual([
      ['student_id', 'p1'],
    ]);
    expect(eqFiltersFor('p1', 'teacher', { ...base, studentId: 's1' })).toEqual([
      ['teacher_id', 'p1'],
      ['student_id', 's1'],
    ]);
    expect(eqFiltersFor('p1', 'admin', base)).toEqual([]);
  });
});

describe('search pattern', () => {
  it('escapes ilike wildcards and wraps the text', () => {
    expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
    expect(searchPatternFor({ ...base, search: 'Blues' })).toBe('%Blues%');
    expect(searchPatternFor(base)).toBeNull();
  });
});
