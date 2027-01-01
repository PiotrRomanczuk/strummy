import {
  applyLessonChange,
  cancelLessonsForEvents,
  lessonChangeFor,
  type ImportedLesson,
} from './calendar-event-changes';
import { logger } from '@/lib/logger';

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn() },
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));

/** An admin needs no link: the lessons below follow their events. */
const ADMIN = { profileId: 'teacher-1', isAdmin: true };

const lesson = (overrides: Partial<ImportedLesson> = {}): ImportedLesson => ({
  id: 'lesson-1',
  student_id: 'student-1',
  status: 'SCHEDULED',
  scheduled_at: '2026-12-01T17:00:00+00:00',
  duration_minutes: 60,
  updated_at: '2026-11-20T10:00:00+00:00',
  ...overrides,
});

describe('lessonChangeFor: edges', () => {
  it('sees a one-millisecond move as a move', () => {
    const event = { startTime: '2026-12-01T17:00:00.001Z', durationMinutes: 60 };
    expect(lessonChangeFor(lesson(), event)).toMatchObject({ kind: 'reschedule' });
  });

  it.each([
    ['Z', '2026-12-01T17:00:00Z'],
    ['+01:00 (Warsaw winter)', '2026-12-01T18:00:00+01:00'],
    ['-05:00 (New York)', '2026-12-01T12:00:00-05:00'],
  ])('does not move a lesson for the same instant written with %s', (_label, startTime) => {
    expect(lessonChangeFor(lesson(), { startTime, durationMinutes: 60 })).toEqual({ kind: 'none' });
  });

  it('keeps the same instant across the autumn DST change in Warsaw', () => {
    const dst = lesson({ scheduled_at: '2026-10-25T01:30:00Z' }); // 02:30 CET, the second 02:30
    const event = { startTime: '2026-10-25T02:30:00+01:00', durationMinutes: 60 };
    expect(lessonChangeFor(dst, event)).toEqual({ kind: 'none' });
    const first = { startTime: '2026-10-25T02:30:00+02:00', durationMinutes: 60 }; // 00:30Z
    expect(lessonChangeFor(dst, first)).toMatchObject({ kind: 'reschedule' });
  });

  it('follows an event moved into the past, because the calendar is the source for a scheduled lesson', () => {
    const event = { startTime: '2020-01-01T10:00:00Z', durationMinutes: 60 };
    expect(lessonChangeFor(lesson(), event)).toEqual({
      kind: 'reschedule',
      scheduledAt: '2020-01-01T10:00:00Z',
      durationMinutes: 60,
    });
  });

  it('does nothing when neither side knows the length and the start is the same', () => {
    const event = { startTime: '2026-12-01T17:00:00Z', durationMinutes: null };
    expect(lessonChangeFor(lesson({ duration_minutes: null }), event)).toEqual({ kind: 'none' });
  });

  it('resizes a lesson that had no length once the event has one', () => {
    const event = { startTime: '2026-12-01T17:00:00Z', durationMinutes: 45 };
    expect(lessonChangeFor(lesson({ duration_minutes: null }), event)).toMatchObject({
      kind: 'reschedule',
      durationMinutes: 45,
    });
  });

  it.each([
    ['the same moment as the lesson save', '2026-11-20T10:00:00Z', 'reschedule'],
    ['one second after the lesson save', '2026-11-20T10:00:01Z', 'reschedule'],
    [
      'one second before the lesson save (older update arriving late)',
      '2026-11-20T09:59:59Z',
      'none',
    ],
    ['an unreadable date (event is taken as the newer)', 'yesterday-ish', 'reschedule'],
    ['an empty string (event is taken as the newer)', '', 'reschedule'],
  ])('when the event last changed %s the answer is %s', (_label, updatedAt, kind) => {
    const event = { startTime: '2026-12-03T17:00:00Z', durationMinutes: 60, updatedAt };
    expect(lessonChangeFor(lesson(), event).kind).toBe(kind);
  });

  it.each([
    ['missing (an all-day event)', undefined],
    ['empty', ''],
    ['unreadable', 'some day'],
  ])('leaves the lesson alone when the start of the event is %s', (_label, startTime) => {
    const event = { startTime: startTime as string, durationMinutes: 90 };
    expect(lessonChangeFor(lesson(), event)).toEqual({ kind: 'none' });
  });

  it('does not change the lesson or the event it reads', () => {
    const l = Object.freeze(lesson());
    const e = Object.freeze({ startTime: '2026-12-03T17:00:00Z', durationMinutes: 90 });
    expect(() => lessonChangeFor(l, e)).not.toThrow();
  });
});

describe('cancelLessonsForEvents: edges', () => {
  beforeEach(() => jest.clearAllMocks());

  function fakeAdmin(result: { data: unknown; error: { message: string } | null }) {
    const calls: Array<[string, unknown[]]> = [];
    const query: Record<string, unknown> = {};
    for (const m of ['update', 'eq', 'in', 'is', 'select']) {
      query[m] = (...args: unknown[]) => {
        calls.push([m, args]);
        return query;
      };
    }
    query.then = (resolve: (r: unknown) => void) => resolve(result);
    return { admin: { from: () => query } as never, calls };
  }

  it('sends a long list of ids, duplicates included, in one query', async () => {
    const ids = Array.from({ length: 1000 }, (_v, i) => `ev-${i % 500}`);
    const { admin, calls } = fakeAdmin({ data: [], error: null });
    await expect(cancelLessonsForEvents(admin, 'teacher-1', ids)).resolves.toBe(0);
    expect(calls.find(([m]) => m === 'in')?.[1]).toEqual(['google_event_id', ids]);
  });

  it('scopes the cancel to this teacher, to SCHEDULED, and to lessons not deleted', async () => {
    const { admin, calls } = fakeAdmin({ data: [{ id: 'l1' }], error: null });
    await cancelLessonsForEvents(admin, 'teacher-1', ['ev']);
    expect(calls).toEqual(
      expect.arrayContaining([
        ['eq', ['teacher_id', 'teacher-1']],
        ['eq', ['status', 'SCHEDULED']],
        ['is', ['deleted_at', null]],
      ])
    );
  });

  it('logs the count only: no event ids and no teacher id', async () => {
    const { admin } = fakeAdmin({ data: [{ id: 'l1' }, { id: 'l2' }], error: null });
    await cancelLessonsForEvents(admin, 'teacher-secret-id', ['ev-private-1']);
    const logged = JSON.stringify((logger.info as jest.Mock).mock.calls);
    expect(logged).toContain('2');
    expect(logged).not.toContain('ev-private-1');
    expect(logged).not.toContain('teacher-secret-id');
  });
});

describe('applyLessonChange: edges', () => {
  beforeEach(() => jest.clearAllMocks());

  it('leaves a COMPLETED lesson alone even when its event moved a year', async () => {
    const from = jest.fn();
    const changed = await applyLessonChange(
      { from } as never,
      lesson({ status: 'COMPLETED' }),
      {
        startTime: '2027-12-01T17:00:00Z',
        durationMinutes: 60,
      },
      ADMIN
    );
    expect(changed).toBe(false);
    expect(from).not.toHaveBeenCalled();
  });

  it('returns false and logs only the lesson id and message when the update fails', async () => {
    const query: Record<string, unknown> = {};
    for (const m of ['update', 'eq']) query[m] = () => query;
    query.then = (resolve: (r: unknown) => void) => resolve({ error: { message: 'rls denied' } });
    const changed = await applyLessonChange(
      { from: () => query } as never,
      lesson(),
      {
        startTime: '2026-12-03T17:00:00Z',
        durationMinutes: 60,
      },
      ADMIN
    );
    expect(changed).toBe(false);
    expect((logger.error as jest.Mock).mock.calls[0][1]).toEqual({
      lessonId: 'lesson-1',
      error: 'rls denied',
    });
  });
});
