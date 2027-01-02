/**
 * Calendar actions under real sessions (`actAs`) on the dev stack. The syncs
 * write with the service role, so their own checks are the access control;
 * rows are read back with the service role. Google and the auth-event log are
 * faked. Disconnecting Google: calendar-actions.disconnect.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { calendar_v3 } from 'googleapis';

import {
  actAs,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  getGoogleEvents,
  getPotentialCustomerEvents,
  syncAllLessonsFromCalendar,
  syncLessonsFromCalendar,
} from './calendar-actions';
import { SYNC_REFUSED } from './calendar-sync.helpers';

const mockListEvents = jest.fn();
jest.mock('googleapis', () => ({
  google: {
    calendar: () => ({ events: { list: (...args: unknown[]) => mockListEvents(...args) } }),
  },
}));
jest.mock('@/lib/google', () => ({
  ...jest.requireActual('@/lib/google'),
  getGoogleOAuth2Client: () => ({ setCredentials: () => undefined }),
}));
// The logger writes auth_events rows; a test run leaves none behind.
jest.mock('@/lib/auth/auth-event-logger', () => ({
  ...jest.requireActual('@/lib/auth/auth-event-logger'),
  logShadowUserCreated: jest.fn(),
}));

const RUN = `rls-cal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const REFUSED = { success: false, error: SYNC_REFUSED };

/** A Calendly-booked event (the only kind the sync imports) with these attendees. */
function lessonEvent(id: string, ...attendees: string[]): calendar_v3.Schema$Event {
  return {
    id: `${RUN}-${id}`,
    summary: `RLS calendar sync ${id}`,
    description: 'Powered by Calendly.com',
    start: { dateTime: new Date().toISOString() },
    attendees: attendees.map((email) => ({ email })),
  };
}

describeIfRls('calendar sync actions on the real database', () => {
  let fx: TwoTeacherFixture;
  const createdLessonIds: string[] = [];
  const A1 = () => fx.studentA1.email;

  const calendarReturns = (...items: calendar_v3.Schema$Event[]) =>
    mockListEvents.mockResolvedValue({ data: { items } });

  /** Lessons a sync made for this run's events, collected for deletion. */
  const runLessons = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('id, teacher_id, student_id, google_event_id')
      .like('google_event_id', `${RUN}-%`);
    if (error) throw new Error(error.message);
    createdLessonIds.push(...(data ?? []).map((row: { id: string }) => row.id));
    return data ?? [];
  };

  /** The student's profile, plus any second profile a shadow upsert would have made. */
  const profilesOf = async (user: SeededUser) => {
    const { data } = await fx.service
      .from('profiles')
      .select('id, full_name, is_student')
      .or(`email.eq.${user.email},id.eq.${user.userId}`);
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service.from('user_integrations').insert({
      user_id: fx.teacherA.userId,
      provider: 'google',
      access_token: `${RUN}-token`,
      refresh_token: `${RUN}-refresh`,
      expires_at: Date.now() + 3_600_000,
    });
    if (error) throw new Error(`seed user_integrations failed: ${error.message}`);
  }, 60_000);

  afterEach(async () => {
    await runLessons();
    if (createdLessonIds.length === 0) return;
    const { error } = await fx.service.from('lessons').delete().in('id', createdLessonIds);
    if (error) throw new Error(`lesson cleanup failed: ${error.message}`);
    createdLessonIds.length = 0;
  });

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('user_integrations').delete().eq('user_id', fx.teacherA.userId);
    await fx.cleanup();
  });

  it.each([
    ['a student syncing one student', () => fx.studentA1, () => syncLessonsFromCalendar(A1())],
    ['a student syncing everything', () => fx.studentA1, () => syncAllLessonsFromCalendar()],
    [
      "teacher B for A's student by address",
      () => fx.teacherB,
      () => syncLessonsFromCalendar(A1()),
    ],
    [
      "teacher B for A's student by id",
      () => fx.teacherB,
      () => syncLessonsFromCalendar(A1(), fx.studentA1.id),
    ],
    [
      'teacher A for an id that is not a student',
      () => fx.teacherA,
      () => syncLessonsFromCalendar(fx.teacherB.email, fx.teacherB.id),
    ],
  ])('refuses %s: no calendar read, no lesson, no profile change', async (_case, who, sync) => {
    const before = await profilesOf(fx.studentA1);
    calendarReturns(lessonEvent('refused', A1()));
    await actAs(who());

    await expect(sync()).resolves.toEqual(REFUSED);

    expect(mockListEvents).not.toHaveBeenCalled();
    expect(await runLessons()).toEqual([]);
    expect(await profilesOf(fx.studentA1)).toEqual(before);
  });

  it.each([
    ['by address', () => syncLessonsFromCalendar(fx.studentA1.email)],
    ['by id', () => syncLessonsFromCalendar(fx.studentA1.email, fx.studentA1.id)],
  ])('imports the lesson of teacher A’s own student (%s)', async (_how, sync) => {
    const event = lessonEvent('own', fx.studentA1.email);
    calendarReturns(event);
    await actAs(fx.teacherA);

    await expect(sync()).resolves.toEqual({ success: true, count: 1 });

    expect(await runLessons()).toEqual([
      expect.objectContaining({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        google_event_id: event.id,
      }),
    ]);
  });

  it.each([
    ["another student's address", () => fx.studentB1.email],
    ['an address no profile holds', () => `${RUN}-nobody@example.com`],
  ])('refuses a student id given with %s: no calendar read, no lesson', async (_case, address) => {
    calendarReturns(lessonEvent('mismatch', address()));
    await actAs(fx.teacherA);

    await expect(syncLessonsFromCalendar(address(), fx.studentA1.id)).resolves.toEqual(REFUSED);

    expect(mockListEvents).not.toHaveBeenCalled();
    expect(await runLessons()).toEqual([]);
  });

  it.each([
    ['its address in capitals', async () => fx.studentA1.email.toUpperCase()],
    [
      'its invited address',
      async () => {
        const invited = `${RUN}-invited@example.com`;
        const { error } = await fx.service
          .from('profiles')
          .update({ invite_email: invited })
          .eq('id', fx.studentA1.id);
        if (error) throw new Error(`seed invite_email failed: ${error.message}`);
        return invited;
      },
    ],
  ])('imports by student id given with %s', async (_case, addressOf) => {
    try {
      const address = await addressOf();
      const event = lessonEvent('own-address', address);
      calendarReturns(event);
      await actAs(fx.teacherA);

      await expect(syncLessonsFromCalendar(address, fx.studentA1.id)).resolves.toEqual({
        success: true,
        count: 1,
      });

      expect(await runLessons()).toEqual([
        expect.objectContaining({ student_id: fx.studentA1.id, google_event_id: event.id }),
      ]);
    } finally {
      await fx.service.from('profiles').update({ invite_email: null }).eq('id', fx.studentA1.id);
    }
  });

  const slot = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  /** `lesson` linked to an event at `start`, synced by teacher A, read back, unlinked. */
  const syncMovedEvent = async (
    lesson: { id: string },
    patch: Record<string, unknown>,
    updated: string
  ) => {
    const start = slot(3);
    const event = {
      ...lessonEvent('ev', fx.studentA1.email),
      start: { dateTime: start },
      end: { dateTime: new Date(Date.parse(start) + 45 * 60_000).toISOString() },
      updated,
    };
    await updateRow(fx.service, 'lessons', lesson.id, { google_event_id: event.id, ...patch });
    const before = await fx.service.from('lessons').select('*').eq('id', lesson.id).single();
    try {
      calendarReturns(event);
      await actAs(fx.teacherA);
      await expect(syncLessonsFromCalendar(fx.studentA1.email)).resolves.toEqual({
        success: true,
        count: 0,
      });
      const after = await fx.service.from('lessons').select('*').eq('id', lesson.id).single();
      return { start, before: before.data, after: after.data };
    } finally {
      await updateRow(fx.service, 'lessons', lesson.id, {
        google_event_id: null,
        status: 'SCHEDULED',
      });
    }
  };

  it("moves and resizes teacher A's own scheduled lesson with its event", async () => {
    const { start, after } = await syncMovedEvent(fx.lessonA, {}, slot(1));

    expect(Date.parse(after.scheduled_at)).toBe(Date.parse(start));
    expect(after.duration_minutes).toBe(45);
    expect(after.title).toBe('RLS fixture lesson');
  });

  it.each([
    ['a completed lesson', () => fx.lessonA, { status: 'COMPLETED' }, 1],
    ['a lesson saved after the event changed', () => fx.lessonA, {}, -1],
    ["teacher B's lesson with the same event id", () => fx.lessonB, {}, 1],
  ])('leaves %s where it was', async (_case, lesson, patch, eventAgeDays) => {
    const { before, after } = await syncMovedEvent(lesson(), patch, slot(eventAgeDays));

    expect(after.scheduled_at).toBe(before.scheduled_at);
    expect(after.duration_minutes).toBe(before.duration_minutes);
  });

  it('stores the length of the event on an imported lesson', async () => {
    const event = lessonEvent('length', fx.studentA1.email);
    const startsAt = Date.parse(event.start!.dateTime!);
    calendarReturns({
      ...event,
      end: { dateTime: new Date(startsAt + 30 * 60_000).toISOString() },
    });
    await actAs(fx.teacherA);

    await expect(syncLessonsFromCalendar(fx.studentA1.email)).resolves.toEqual({
      success: true,
      count: 1,
    });

    const { data } = await fx.service
      .from('lessons')
      .select('duration_minutes')
      .eq('google_event_id', event.id!);
    expect(data).toEqual([{ duration_minutes: 30 }]);
  });

  it("reads the caller's own calendar; without Google it answers null", async () => {
    const lesson = lessonEvent('read', fx.studentA1.email);
    const lunch = { ...lesson, id: `${RUN}-lunch`, description: 'Lunch' };
    calendarReturns(lesson, lunch);
    await actAs(fx.teacherA);
    await expect(getGoogleEvents()).resolves.toEqual([lesson]);
    await expect(getPotentialCustomerEvents()).resolves.toEqual([lesson, lunch]);

    await actAs(fx.teacherB);
    await expect(getGoogleEvents()).resolves.toBeNull();
    await expect(getPotentialCustomerEvents()).resolves.toBeNull();
  });

  it('reports a Google failure without its details', async () => {
    mockListEvents.mockRejectedValue(new Error('quota exceeded for project 42'));
    await actAs(fx.teacherA);
    await expect(syncLessonsFromCalendar(fx.studentA1.email)).rejects.toThrow(
      /^Failed to sync lessons$/
    );
    await expect(syncAllLessonsFromCalendar()).rejects.toThrow(/^Failed to sync all lessons$/);
  });

  it("sync-all imports teacher A's own student and skips teacher B's", async () => {
    const beforeB1 = await profilesOf(fx.studentB1);
    const own = lessonEvent('all-own', fx.teacherA.email, fx.studentA1.email);
    const others = lessonEvent('all-other', fx.studentB1.email);
    calendarReturns(own, others);
    await actAs(fx.teacherA);

    await expect(syncAllLessonsFromCalendar()).resolves.toEqual({ success: true, count: 1 });

    expect(await runLessons()).toEqual([
      expect.objectContaining({ student_id: fx.studentA1.id, google_event_id: own.id }),
    ]);
    expect(await profilesOf(fx.studentB1)).toEqual(beforeB1);
  });

  describe('an address no profile holds', () => {
    const address = (name: string) => `${RUN}-${name}@${RLS_EMAIL_DOMAIN}`;

    /** The profiles this run made for its new addresses. */
    const newStudents = async () => {
      const { data, error } = await fx.service
        .from('profiles')
        .select('id, email, user_id, is_shadow, is_student')
        .like('email', `${RUN}-%`)
        .order('email');
      if (error) throw new Error(error.message);
      return data ?? [];
    };

    beforeAll(async () => {
      // A seeded teacher is a demo account, which may not add students.
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    });

    afterEach(async () => {
      const ids = (await newStudents()).map((profile) => profile.id);
      if (ids.length === 0) return;
      for (const [table, column] of [
        ['lessons', 'student_id'],
        ['teacher_student_links', 'student_id'],
        ['profiles', 'id'],
      ]) {
        const { error } = await fx.service.from(table).delete().in(column, ids);
        if (error) throw new Error(`${table} cleanup failed: ${error.message}`);
      }
    });

    it.each([
      ['syncing that one student', ['one'], () => syncLessonsFromCalendar(address('one'))],
      ['syncing everything', ['one', 'two'], () => syncAllLessonsFromCalendar()],
    ])(
      'becomes a shadow student without a sign-in account, with the lesson: %s',
      async (_how, names, sync) => {
        const lunch = { ...lessonEvent('lunch', address('guest')), description: 'Lunch' };
        calendarReturns(
          ...names.map((name) => lessonEvent(name, fx.teacherA.email, address(name))),
          lunch
        );
        await actAs(fx.teacherA);

        await expect(sync()).resolves.toEqual({ success: true, count: names.length });

        const students = await newStudents();
        const shadow = { user_id: null, is_shadow: true, is_student: true };
        expect(students).toMatchObject(names.map((name) => ({ email: address(name), ...shadow })));
        const lessons = (await runLessons()).map((lesson) => [
          lesson.google_event_id,
          lesson.teacher_id,
          lesson.student_id,
        ]);
        expect(lessons.sort()).toEqual(
          names.map((name, i) => [`${RUN}-${name}`, fx.teacherA.id, students[i].id])
        );
      }
    );
  });
});
