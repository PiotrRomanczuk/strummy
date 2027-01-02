import { fetchAndSyncRecentEvents, syncGoogleEventsForUser } from './google-calendar-sync';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCalendarEventsInRangeAdmin } from '@/lib/google';
import { resolveLessonStudent } from '@/lib/services/calendar-attendee';
import { logger } from '@/lib/logger';
import { mayTeachStudentAs } from '@/lib/access/teacher-student-check';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/google', () => ({ getCalendarEventsInRangeAdmin: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));
jest.mock('@/lib/access/teacher-student-check', () => ({ mayTeachStudentAs: jest.fn() }));
jest.mock('@/lib/services/calendar-attendee', () => ({
  ...jest.requireActual('@/lib/services/calendar-attendee'),
  resolveLessonStudent: jest.fn(),
}));

type Row = Record<string, unknown>;
const DAY = 86_400_000;
const NOW = new Date('2026-12-06T12:00:00Z');
const TEACHER = { id: 'teacher-profile', email: 'teacher@example.com' };
const calendly = 'Powered by Calendly.com';

/** `lessons` is a live table: the lookup, the insert and the update all see the same rows. */
function fakeAdmin(opts: { profile?: Row | null; lessons?: Row[]; insertError?: string } = {}) {
  const lessons: Row[] = opts.lessons ?? [];
  const inserts: Row[] = [];
  const updates: Row[] = [];
  const from = (table: string) => {
    const filters: Array<[string, unknown]> = [];
    let mode: 'select' | 'insert' | 'update' = 'select';
    let payload: Row = {};
    const query: Record<string, unknown> = {};
    let columns: string[] = [];
    // Only the selected columns come back, as from the database.
    const pick = (row: Row) => Object.fromEntries(columns.map((c) => [c, row[c]]));
    query.select = (list: string) => ((columns = list.split(', ')), query);
    query.eq = (col: string, value: unknown) => (filters.push([col, value]), query);
    for (const m of ['in', 'is']) query[m] = () => query;
    query.insert = (row: Row) => ((mode = 'insert'), (payload = row), query);
    query.update = (row: Row) => ((mode = 'update'), (payload = row), query);
    const settle = () => {
      if (table === 'profiles') {
        return opts.profile === null
          ? { data: null, error: { message: 'none' } }
          : { data: pick(opts.profile ?? TEACHER), error: null };
      }
      if (mode === 'insert') {
        if (opts.insertError) return { data: null, error: { message: opts.insertError } };
        inserts.push(payload);
        lessons.push({ ...payload, id: `lesson-${lessons.length}`, deleted_at: null });
        return { data: null, error: null };
      }
      if (mode === 'update') {
        updates.push(payload);
        // No row matched: an update that selects answers with an empty list, not null.
        return { data: [], error: null };
      }
      const hit = lessons.find((l) => filters.every(([c, v]) => l[c] === v));
      return { data: hit ? pick(hit) : null, error: hit ? null : { message: 'no rows' } };
    };
    query.single = async () => settle();
    query.then = (resolve: (r: unknown) => void) => resolve(settle());
    return query;
  };
  (createAdminClient as jest.Mock).mockReturnValue({ from });
  return { inserts, updates, lessons };
}

const event = (over: Record<string, unknown> = {}) => ({
  id: 'ev-1',
  summary: 'Ada i nauczyciel',
  description: calendly,
  start: { dateTime: '2026-12-10T17:00:00+01:00' },
  end: { dateTime: '2026-12-10T18:00:00+01:00' },
  attendees: [{ email: 'ada@example.com' }],
  ...over,
});

const logged = () =>
  JSON.stringify([
    ...(logger.info as jest.Mock).mock.calls,
    ...(logger.warn as jest.Mock).mock.calls,
  ]);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(NOW);
  (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([]);
  (resolveLessonStudent as jest.Mock).mockResolvedValue({
    ok: true,
    studentId: 'ada',
    via: 'student',
  });
  (mayTeachStudentAs as jest.Mock).mockResolvedValue(true);
});
afterEach(() => jest.useRealTimers());

describe('fetchAndSyncRecentEvents: window and failures', () => {
  it('reads exactly 14 days back and 30 days forward, with cancelled events included', async () => {
    fakeAdmin();
    await fetchAndSyncRecentEvents('auth-1');
    const [userId, from, to, options] = (getCalendarEventsInRangeAdmin as jest.Mock).mock.calls[0];
    expect(userId).toBe('auth-1');
    expect(NOW.getTime() - from.getTime()).toBe(14 * DAY);
    expect(to.getTime() - NOW.getTime()).toBe(30 * DAY);
    expect(options).toEqual({ includeCancelled: true });
  });

  it('answers a clean failure when the Google account has no profile', async () => {
    fakeAdmin({ profile: null });
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toEqual({
      success: false,
      error: 'Teacher profile not found',
    });
    expect(getCalendarEventsInRangeAdmin).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a 401 from Google',
      Object.assign(new Error('Invalid Credentials'), { code: 401 }),
      'Invalid Credentials',
    ],
    [
      'a 410 from Google',
      Object.assign(new Error('Sync token is no longer valid'), { code: 410 }),
      'Sync token is no longer valid',
    ],
    ['a rejection that is not an Error', 'boom', 'Unknown error'],
  ])('answers success false and imports nothing after %s', async (_label, failure, message) => {
    const { inserts } = fakeAdmin();
    (getCalendarEventsInRangeAdmin as jest.Mock).mockRejectedValue(failure);
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toEqual({
      success: false,
      error: message,
    });
    expect(inserts).toEqual([]);
  });

  it('counts zero for an empty page and writes nothing', async () => {
    const { inserts } = fakeAdmin();
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toMatchObject({
      success: true,
      count: 0,
      updated: 0,
      cancelled: 0,
      skipped: 0,
    });
    expect(inserts).toEqual([]);
  });
});

describe('fetchAndSyncRecentEvents: which events become lessons', () => {
  it.each([
    ['has attendees: undefined', event({ attendees: undefined })],
    ['has an empty attendee list', event({ attendees: [] })],
    ['is cancelled', event({ status: 'cancelled' })],
    ['has no Calendly marker', event({ description: undefined })],
    ['is titled for English', event({ summary: 'Angielski Ada' })],
  ])('imports nothing for an event that %s', async (_label, ev) => {
    const { inserts } = fakeAdmin();
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([ev]);
    // A sync that failed half-way would import nothing either.
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toMatchObject({
      success: true,
      count: 0,
    });
    expect(inserts).toEqual([]);
  });

  it('skips an all-day event: no error, no lesson, and the imported lesson keeps its time', async () => {
    const allDay = { start: { date: '2026-12-10' }, end: { date: '2026-12-11' } };
    const { inserts, updates } = fakeAdmin({
      lessons: [
        {
          id: 'a',
          google_event_id: 'ev-1',
          teacher_id: TEACHER.id,
          deleted_at: null,
          status: 'SCHEDULED',
          scheduled_at: '2026-12-10T16:00:00Z',
          duration_minutes: 60,
          updated_at: '2026-11-01T00:00:00Z',
        },
      ],
    });
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([
      event(allDay),
      event({ id: 'ev-2', ...allDay }),
      event({ id: 'ev-3' }),
    ]);
    const result = await fetchAndSyncRecentEvents('auth-1');
    expect(result).toMatchObject({ success: true, count: 1, updated: 0, skipped: 0 });
    expect(inserts.map((row) => row.google_event_id)).toEqual(['ev-3']);
    expect(updates).toEqual([]);
    expect(logger.info).toHaveBeenCalledWith(
      '[WebhookSync] Sync complete',
      expect.objectContaining({ allDaySkipped: 2 })
    );
  });

  it.each([
    ['one hour', event(), 60],
    [
      'five minutes (too short to be a lesson)',
      event({ end: { dateTime: '2026-12-10T17:05:00+01:00' } }),
      null,
    ],
    ['no end at all', event({ end: undefined }), null],
  ])('stores the length of an event of %s', async (_label, ev, expected) => {
    const { inserts } = fakeAdmin();
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([ev]);
    await fetchAndSyncRecentEvents('auth-1');
    expect(inserts).toHaveLength(1);
    expect(inserts[0].duration_minutes).toBe(expected);
  });

  it('passes the teacher e-mail as empty text when the profile has none', async () => {
    fakeAdmin({ profile: { id: 'teacher-profile', email: null } });
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([event()]);
    await fetchAndSyncRecentEvents('auth-1');
    expect((resolveLessonStudent as jest.Mock).mock.calls[0][1]).toBe('');
  });

  it.each([
    [true, true],
    [false, false],
    [null, false],
  ])('reads is_admin %s from the profile: imports as admin = %s', async (isAdmin, expected) => {
    fakeAdmin({ profile: { ...TEACHER, is_admin: isAdmin } });
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([event()]);
    await fetchAndSyncRecentEvents('auth-1');
    expect((mayTeachStudentAs as jest.Mock).mock.calls[0][1]).toEqual({
      profileId: TEACHER.id,
      isAdmin: expected,
    });
  });

  it('turns a week of calendar lessons into as many lessons, and nothing else', async () => {
    const { inserts } = fakeAdmin();
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-11'];
    const week = days.map((day) =>
      event({
        id: `ev-${day}`,
        start: { dateTime: `${day}T17:00:00+01:00` },
        end: { dateTime: `${day}T18:00:00+01:00` },
      })
    );
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([
      ...week,
      event({ id: 'ev-english', summary: 'Ang Ada i nauczyciel' }),
      event({ id: 'ev-concert', summary: 'Concert', description: 'Tickets', attendees: [] }),
    ]);
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toMatchObject({ count: 4 });
    expect(inserts.map((row) => [row.google_event_id, row.scheduled_at])).toEqual(
      days.map((day) => [`ev-${day}`, `${day}T17:00:00+01:00`])
    );
  });

  it('does not look up the student of an event that is already imported', async () => {
    const { inserts } = fakeAdmin({ lessons: [{ id: 'a', google_event_id: 'ev-1' }] });
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([event()]);
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toMatchObject({
      success: true,
      count: 0,
      skipped: 1,
    });
    expect(resolveLessonStudent).not.toHaveBeenCalled();
    expect(inserts).toEqual([]);
  });

  it('imports an event delivered twice in one page only once', async () => {
    const { inserts } = fakeAdmin();
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([event(), event()]);
    await expect(fetchAndSyncRecentEvents('auth-1')).resolves.toMatchObject({
      count: 1,
      skipped: 1,
    });
    expect(inserts).toHaveLength(1);
  });

  it('logs counts only: no attendee address and no title', async () => {
    fakeAdmin();
    (getCalendarEventsInRangeAdmin as jest.Mock).mockResolvedValue([event()]);
    await fetchAndSyncRecentEvents('auth-1');
    expect(logged()).not.toContain('ada@example.com');
    expect(logged()).not.toContain('Ada i nauczyciel');
  });
});

describe('syncGoogleEventsForUser: edges', () => {
  const teacher = { profileId: 'teacher-profile', email: 'teacher@example.com' };
  const importEvent = {
    googleEventId: 'ev-1',
    title: '',
    startTime: '2026-12-10T16:00:00Z',
    attendees: [{ email: 'ada@example.com' }],
    durationMinutes: 60,
  };

  it('gives an untitled event the title "Lesson"', async () => {
    const { inserts } = fakeAdmin();
    await syncGoogleEventsForUser(teacher, [importEvent]);
    expect(inserts[0]).toMatchObject({
      title: 'Lesson',
      status: 'SCHEDULED',
      teacher_id: 'teacher-profile',
    });
  });

  it('leaves an event for the teacher, with the readable reason, when no student is found', async () => {
    const { inserts } = fakeAdmin();
    (resolveLessonStudent as jest.Mock).mockResolvedValue({ ok: false, reason: 'several_unknown' });
    const { results } = await syncGoogleEventsForUser(teacher, [importEvent]);
    expect(inserts).toEqual([]);
    expect(results[0]).toMatchObject({
      success: false,
      error: expect.stringContaining('Several unknown'),
    });
  });

  it('skips, with a fixed reason, an event whose student the teacher does not teach', async () => {
    const { inserts } = fakeAdmin();
    (mayTeachStudentAs as jest.Mock).mockResolvedValue(false);
    const { results } = await syncGoogleEventsForUser(teacher, [importEvent]);
    expect(inserts).toEqual([]);
    expect(results[0]).toEqual({
      eventId: 'ev-1',
      success: false,
      error: 'The student is not yours — an admin assigns them to a teacher',
    });
    expect(mayTeachStudentAs).toHaveBeenCalledWith(
      expect.anything(),
      { profileId: 'teacher-profile', isAdmin: false },
      'ada'
    );
  });

  it('asks as an admin when the calendar belongs to an admin', async () => {
    fakeAdmin();
    await syncGoogleEventsForUser({ ...teacher, isAdmin: true }, [importEvent]);
    expect((mayTeachStudentAs as jest.Mock).mock.calls[0][1]).toEqual({
      profileId: 'teacher-profile',
      isAdmin: true,
    });
  });

  it('does not move the lesson of an ended collaboration with its event', async () => {
    (mayTeachStudentAs as jest.Mock).mockResolvedValue(false);
    const { updates } = fakeAdmin({
      lessons: [
        {
          id: 'a',
          google_event_id: 'ev-1',
          teacher_id: 'teacher-profile',
          student_id: 'ada',
          deleted_at: null,
          status: 'SCHEDULED',
          scheduled_at: '2026-12-01T10:00:00Z',
          duration_minutes: 60,
          updated_at: '2026-11-01T00:00:00Z',
        },
      ],
    });
    const { results } = await syncGoogleEventsForUser(teacher, [importEvent]);
    expect(updates).toEqual([]);
    expect(results[0]).toMatchObject({ updated: false, error: 'Already imported' });
  });

  it('skips the attendee lookup when the teacher picked the student by hand', async () => {
    const { inserts } = fakeAdmin();
    await syncGoogleEventsForUser(teacher, [
      { ...importEvent, manualStudentId: 'bob', attendees: [] },
    ]);
    expect(resolveLessonStudent).not.toHaveBeenCalled();
    expect(inserts[0].student_id).toBe('bob');
  });

  it("reports an insert error as that event's result and keeps going with the next event", async () => {
    fakeAdmin({ insertError: 'check constraint' });
    const { results } = await syncGoogleEventsForUser(teacher, [
      importEvent,
      { ...importEvent, googleEventId: 'ev-2' },
    ]);
    expect(results.map((r) => r.error)).toEqual(['check constraint', 'check constraint']);
  });

  it('does not follow an event whose lesson belongs to another teacher, or is deleted', async () => {
    const base = {
      google_event_id: 'ev-1',
      status: 'SCHEDULED',
      scheduled_at: '2026-12-01T10:00:00Z',
      duration_minutes: 60,
      updated_at: '2026-11-01T00:00:00Z',
    };
    const { updates } = fakeAdmin({
      lessons: [
        { ...base, id: 'a', teacher_id: 'someone-else', deleted_at: null },
        {
          ...base,
          id: 'b',
          google_event_id: 'ev-2',
          teacher_id: 'teacher-profile',
          deleted_at: '2026-11-30T00:00:00Z',
        },
      ],
    });
    const { results } = await syncGoogleEventsForUser(teacher, [
      importEvent,
      { ...importEvent, googleEventId: 'ev-2' },
    ]);
    expect(updates).toEqual([]);
    expect(results.every((r) => r.error === 'Already imported' && !r.updated)).toBe(true);
  });

  it('keeps a lesson saved in Strummy after an older event update arrives late', async () => {
    const { updates } = fakeAdmin({
      lessons: [
        {
          id: 'a',
          google_event_id: 'ev-1',
          teacher_id: 'teacher-profile',
          deleted_at: null,
          status: 'SCHEDULED',
          scheduled_at: '2026-12-01T10:00:00Z',
          duration_minutes: 60,
          updated_at: '2026-12-05T00:00:00Z',
        },
      ],
    });
    const { results } = await syncGoogleEventsForUser(teacher, [
      { ...importEvent, updatedAt: '2026-12-02T00:00:00Z' },
    ]);
    expect(updates).toEqual([]);
    expect(results[0].updated).toBe(false);
  });

  it('does not reopen a cancelled lesson when its event comes back with the same id', async () => {
    const { updates, inserts } = fakeAdmin({
      lessons: [
        {
          id: 'a',
          google_event_id: 'ev-1',
          teacher_id: 'teacher-profile',
          deleted_at: null,
          status: 'CANCELLED',
          scheduled_at: '2026-12-01T10:00:00Z',
          duration_minutes: 60,
          updated_at: '2026-11-01T00:00:00Z',
        },
      ],
    });
    await syncGoogleEventsForUser(teacher, [importEvent]);
    expect(updates).toEqual([]);
    expect(inserts).toEqual([]);
  });
});
