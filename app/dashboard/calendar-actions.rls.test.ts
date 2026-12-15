/**
 * Calendar actions under real sessions (`actAs`) on the dev stack. The syncs
 * write with the service role, so their own checks are the access control;
 * rows are read back with the service role. Only Google is faked.
 */
import type { calendar_v3 } from 'googleapis';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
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

  it.each([
    ["teacher A's own imported lesson follows its event", () => fx.lessonA, 'RLS calendar sync ev'],
    [
      "teacher B's lesson with the same event id stays as it was",
      () => fx.lessonB,
      'RLS fixture lesson',
    ],
  ])('%s', async (_case, lesson, title) => {
    const event = lessonEvent('ev', fx.studentA1.email);
    await fx.service.from('lessons').update({ google_event_id: event.id }).eq('id', lesson().id);
    try {
      calendarReturns(event);
      await actAs(fx.teacherA);
      await expect(syncLessonsFromCalendar(fx.studentA1.email)).resolves.toEqual({
        success: true,
        count: 0,
      });
      const { data } = await fx.service
        .from('lessons')
        .select('id, title')
        .eq('google_event_id', event.id!);
      expect(data).toEqual([{ id: lesson().id, title }]);
    } finally {
      await fx.service
        .from('lessons')
        .update({ google_event_id: null, title: 'RLS fixture lesson' })
        .eq('id', lesson().id);
    }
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
});
