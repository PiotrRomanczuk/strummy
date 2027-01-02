import { calculateAssignmentStatus, type AssignmentStatus } from './AssignmentSchema';

/**
 * Homework is overdue from the day after its due date, by the Warsaw calendar.
 * `lastMoment` is 23:59:59 in Warsaw on the due date; the next second is the
 * next day there, whatever the server's clock (UTC) says.
 */
const DAYS = [
  ['in winter (UTC+1)', '2026-12-24', '2026-12-24T22:59:59Z'],
  ['in summer (UTC+2)', '2026-07-15', '2026-07-15T21:59:59Z'],
  ['the day before the clocks go forward', '2026-03-28', '2026-03-28T22:59:59Z'],
  ['the day the clocks go forward', '2026-03-29', '2026-03-29T21:59:59Z'],
  ['the day before the clocks go back', '2026-10-24', '2026-10-24T21:59:59Z'],
  ['the day the clocks go back', '2026-10-25', '2026-10-25T22:59:59Z'],
  ['the last day of a year', '2026-12-31', '2026-12-31T22:59:59Z'],
  ['28 February of a leap year', '2028-02-28', '2028-02-28T22:59:59Z'],
  ['a leap day', '2028-02-29', '2028-02-29T22:59:59Z'],
] as const;

const OPEN: AssignmentStatus[] = ['not_started', 'in_progress'];
const FINISHED: AssignmentStatus[] = ['completed', 'cancelled'];

describe.each(DAYS)('calculateAssignmentStatus, due %s', (_what, due, lastMoment) => {
  const last = new Date(lastMoment);
  const next = new Date(last.getTime() + 1000);

  it.each(OPEN)('%s: not overdue until the due date ends in Warsaw', (status) => {
    expect(calculateAssignmentStatus(due, status, new Date(`${due}T00:00:01Z`))).toBe(status);
    expect(calculateAssignmentStatus(due, status, last)).toBe(status);
    expect(calculateAssignmentStatus(due, status, next)).toBe('overdue');
  });

  it.each(FINISHED)('%s homework is never overdue', (status) => {
    expect(calculateAssignmentStatus(due, status, next)).toBe(status);
  });
});

describe('calculateAssignmentStatus', () => {
  const noon = new Date('2026-12-24T12:00:00Z');

  it('reads the day of a full timestamp, not its hour', () => {
    expect(calculateAssignmentStatus('2026-12-24T00:00:00.000Z', 'not_started', noon)).toBe(
      'not_started'
    );
    expect(calculateAssignmentStatus('2026-12-23T23:59:59.000Z', 'not_started', noon)).toBe(
      'overdue'
    );
  });

  it.each([null, '', 'not a date'])('homework with the due date %p is never overdue', (due) => {
    expect(calculateAssignmentStatus(due, 'in_progress', noon)).toBe('in_progress');
  });

  // The function falls back to not_started when it is handed no status.
  it.each([
    [null, 'not_started'],
    ['2026-12-25', 'not_started'],
    ['2026-12-23', 'overdue'],
  ])('without a status, homework due %p is %s', (due, expected) => {
    const missing = undefined as unknown as AssignmentStatus;

    expect(calculateAssignmentStatus(due, missing, noon)).toBe(expected);
  });
});
