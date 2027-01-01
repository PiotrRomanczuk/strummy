import {
  deriveEffectiveStatus,
  parseAssignmentListParams,
} from '@/lib/services/assignment-list-params';

const PAST = '2020-01-01T00:00:00Z';
const FUTURE = '2999-01-01T00:00:00Z';

describe('parseAssignmentListParams', () => {
  it('returns defaults for empty params', () => {
    expect(parseAssignmentListParams({})).toEqual({
      status: undefined,
      studentId: undefined,
      search: undefined,
      sort: undefined,
      dir: 'asc',
      page: 1,
      selected: undefined,
    });
  });

  it('falls back to page 1 for a missing or nonsense page param', () => {
    for (const raw of [undefined, '0', '-3', 'abc', '1.5']) {
      expect(parseAssignmentListParams(raw === undefined ? {} : { page: raw }).page).toBe(1);
    }
  });

  it('reads a valid page and the selected id', () => {
    const p = parseAssignmentListParams({ page: '4', selected: 'a-1' });
    expect(p.page).toBe(4);
    expect(p.selected).toBe('a-1');
  });

  it('accepts a valid status and ignores an invalid one', () => {
    expect(parseAssignmentListParams({ status: 'overdue' }).status).toBe('overdue');
    expect(parseAssignmentListParams({ status: 'pending' }).status).toBeUndefined();
    expect(parseAssignmentListParams({ status: 'garbage' }).status).toBeUndefined();
  });

  it('accepts a known tab and ignores an unknown one', () => {
    expect(parseAssignmentListParams({ tab: 'completed' }).tab).toBe('completed');
    expect(parseAssignmentListParams({ tab: 'archive' }).tab).toBeUndefined();
  });

  it('validates sort field and direction', () => {
    expect(parseAssignmentListParams({ sort: 'due_date', dir: 'desc' })).toMatchObject({
      sort: 'due_date',
      dir: 'desc',
    });
    expect(parseAssignmentListParams({ sort: 'nonsense' }).sort).toBeUndefined();
    expect(parseAssignmentListParams({ dir: 'sideways' }).dir).toBe('asc');
  });

  it('trims student and search, and takes the first value of an array param', () => {
    expect(parseAssignmentListParams({ student: '  s9  ', q: '  wonderwall ' })).toMatchObject({
      studentId: 's9',
      search: 'wonderwall',
    });
    expect(parseAssignmentListParams({ status: ['completed', 'overdue'] }).status).toBe(
      'completed'
    );
    expect(parseAssignmentListParams({ q: '   ' }).search).toBeUndefined();
  });
});

describe('deriveEffectiveStatus', () => {
  it('derives overdue for a past-due active assignment', () => {
    expect(deriveEffectiveStatus(PAST, 'not_started')).toBe('overdue');
    expect(deriveEffectiveStatus(PAST, 'in_progress')).toBe('overdue');
  });

  it('keeps completed/cancelled regardless of due date', () => {
    expect(deriveEffectiveStatus(PAST, 'completed')).toBe('completed');
    expect(deriveEffectiveStatus(PAST, 'cancelled')).toBe('cancelled');
  });

  it('leaves future/no due dates on their raw status', () => {
    expect(deriveEffectiveStatus(FUTURE, 'not_started')).toBe('not_started');
    expect(deriveEffectiveStatus(null, 'in_progress')).toBe('in_progress');
  });
});
