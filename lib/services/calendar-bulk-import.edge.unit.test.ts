import { determineLessonStatus, generateMonthChunks } from './calendar-bulk-import';

// Local-time constructors throughout: the chunks are cut on the machine's
// calendar, so the expectations are written on the same calendar.
const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe('generateMonthChunks: edges', () => {
  it('gives no chunks for a reversed range (end before the start month)', () => {
    expect(generateMonthChunks(local(2026, 6, 15), local(2026, 5, 1))).toEqual([]);
  });

  it('cuts the first chunk at the first of the start month and clamps the last to the end', () => {
    const [chunk] = generateMonthChunks(local(2026, 6, 15), local(2026, 6, 20));
    expect(chunk.start).toEqual(local(2026, 6, 1));
    expect(chunk.end).toEqual(local(2026, 6, 20));
  });

  it('does not open a month when the range ends exactly at its first instant', () => {
    expect(generateMonthChunks(local(2026, 1, 10), local(2026, 2, 1))).toHaveLength(1);
    expect(
      generateMonthChunks(local(2026, 1, 10), new Date(local(2026, 2, 1).getTime() + 1))
    ).toHaveLength(2);
  });

  it('runs across the year end with the right labels', () => {
    const chunks = generateMonthChunks(local(2026, 11, 20), local(2027, 1, 10));
    expect(chunks.map((c) => c.label)).toEqual(['Nov 2026', 'Dec 2026', 'Jan 2027']);
  });

  it.each([
    ['a leap February', 2028, 29],
    ['a common February', 2027, 28],
  ])('ends %s on its last day at 23:59:59.999', (_label, year, lastDay) => {
    const [chunk] = generateMonthChunks(local(year, 2, 1), local(year, 3, 5));
    expect(chunk.end.getDate()).toBe(lastDay);
    expect([chunk.end.getHours(), chunk.end.getMinutes(), chunk.end.getSeconds()]).toEqual([
      23, 59, 59,
    ]);
  });

  it('covers the DST months without skipping or repeating one', () => {
    const chunks = generateMonthChunks(local(2026, 3, 1), local(2026, 11, 30));
    expect(chunks).toHaveLength(9);
    expect(chunks.map((c) => c.start.getMonth())).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('does not change the dates it is given', () => {
    const start = local(2026, 6, 15);
    const end = local(2026, 8, 15);
    generateMonthChunks(start, end);
    expect([start, end]).toEqual([local(2026, 6, 15), local(2026, 8, 15)]);
  });
});

describe('determineLessonStatus: edges (clock fixed at 2026-12-06T12:00:00Z)', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-06T12:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it.each([
    ['one millisecond ago', '2026-12-06T11:59:59.999Z', 'COMPLETED'],
    ['this very instant', '2026-12-06T12:00:00Z', 'SCHEDULED'],
    ['one millisecond ahead', '2026-12-06T12:00:00.001Z', 'SCHEDULED'],
    ['the same instant written in Warsaw time', '2026-12-06T13:00:00+01:00', 'SCHEDULED'],
    ['an hour ago written in Warsaw time', '2026-12-06T12:00:00+01:00', 'COMPLETED'],
    ['in 1970', '1970-01-01T00:00:00Z', 'COMPLETED'],
    ['in 2999', '2999-12-31T00:00:00Z', 'SCHEDULED'],
  ])('%s', (_label, start, expected) => {
    expect(determineLessonStatus(start)).toBe(expected);
  });
});
