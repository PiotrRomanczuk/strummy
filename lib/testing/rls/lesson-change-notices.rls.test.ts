/**
 * "Lesson cancelled" and "lesson moved" in the app: what is said, when, and to
 * whom (`20261224153910_lesson_change_notices.sql`).
 *
 * The student reads the new hour of the lesson from these rows and so does the
 * parent, so it has to be Warsaw time whatever zone the database session uses.
 * The expected texts are written out here and compared with the app's own
 * formatter and parent copy, so the SQL and the app cannot drift apart. The app
 * translates a notice by reading its text (notification-text.helpers.ts).
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */
import { formatLongDate, formatTime } from '@/lib/email/recipient-dates';
import { guardianInAppContent } from '@/lib/services/notification-guardian';

import {
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Row = Record<string, unknown>;
type Notice = { notification_type: string; title: string; body: string; action_url: string };

/** In 2035 Warsaw changes its clocks on 25 March and 28 October, both at 01:00 UTC. */
const TIMES: [when: string, scheduledAt: string, warsaw: string][] = [
  ['a winter afternoon', '2035-01-10T15:00:00Z', 'Wednesday, January 10, 2035 at 16:00'],
  ['a summer afternoon', '2035-07-11T14:05:00Z', 'Wednesday, July 11, 2035 at 16:05'],
  ['the hour before summer time', '2035-03-25T00:30:00Z', 'Sunday, March 25, 2035 at 01:30'],
  ['the first hour of summer time', '2035-03-25T01:30:00Z', 'Sunday, March 25, 2035 at 03:30'],
  ['the last hour of summer time', '2035-10-28T00:30:00Z', 'Sunday, October 28, 2035 at 02:30'],
  ['the first hour of winter time', '2035-10-28T01:30:00Z', 'Sunday, October 28, 2035 at 02:30'],
  ['half past midnight in summer', '2035-05-05T22:30:00Z', 'Sunday, May 6, 2035 at 00:30'],
  ['half past midnight on New Year', '2035-12-31T23:30:00Z', 'Tuesday, January 1, 2036 at 00:30'],
];

const PAST = '2026-01-05T12:00:00Z';
const AHEAD = '2035-06-01T12:00:00Z';
const LATER = '2035-06-08T12:00:00Z';
const MOVED = ['lesson_rescheduled'];
const CANCELLED = ['lesson_cancelled'];
const cancel = { status: 'CANCELLED' };
const completed = { status: 'COMPLETED', scheduled_at: PAST };
const deleted = { deleted_at: '2026-12-24T10:00:00Z' };

/** A lesson as it is (SCHEDULED for {@link AHEAD} unless said otherwise), one save, what is told. */
const SAVES: [what: string, lesson: Row, change: Row, told: string[]][] = [
  ['a planned lesson is moved', {}, { scheduled_at: LATER }, MOVED],
  ['a missed lesson is moved ahead', { scheduled_at: PAST }, { scheduled_at: AHEAD }, MOVED],
  [
    'a cancelled lesson is planned again for another time',
    cancel,
    { status: 'SCHEDULED', scheduled_at: LATER },
    MOVED,
  ],
  ['a lesson is moved to a time already past', {}, { scheduled_at: PAST }, []],
  [
    'a completed lesson has its hour corrected',
    completed,
    { scheduled_at: '2026-01-05T13:00Z' },
    [],
  ],
  ['a completed lesson gets a later date', completed, { scheduled_at: AHEAD }, []],
  ['a cancelled lesson is moved', cancel, { scheduled_at: LATER }, []],
  ['a deleted lesson is moved', deleted, { scheduled_at: LATER }, []],
  ['a planned lesson is cancelled', {}, cancel, CANCELLED],
  ['a lesson is moved and cancelled at once', {}, { ...cancel, scheduled_at: LATER }, CANCELLED],
  [
    'a lesson is moved back and cancelled at once',
    {},
    { ...cancel, scheduled_at: PAST },
    CANCELLED,
  ],
  ['a past lesson is recorded as not held', { scheduled_at: PAST }, cancel, []],
  ['a deleted lesson is cancelled', deleted, cancel, []],
  ['a cancelled lesson is saved again', cancel, cancel, []],
  ['only the title changes', {}, { title: 'Renamed' }, []],
];

describeIfRls('lesson change notices', () => {
  let fx: TwoTeacherFixture;
  let parent: SeededUser;
  let otherParent: SeededUser;

  const setProfile = (user: { id: string }, values: Row) =>
    updateRow(fx.service, 'profiles', user.id, values);

  /** A lesson of student A1. */
  const newLesson = (values: Row = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'Notices',
      scheduled_at: AHEAD,
      ...values,
    });
  const save = (lesson: string, change: Row) => updateRow(fx.service, 'lessons', lesson, change);

  /**
   * The rows written for one person. Not read as that person: a closed account
   * reads nothing, so a row it should never have got would go unnoticed.
   */
  async function notices(user: { id: string }, lesson?: string, reader = fx.service) {
    const own = reader
      .from('in_app_notifications')
      .select('notification_type, title, body, action_url')
      .eq('profile_id', user.id);
    const { data, error } = await (lesson ? own.eq('entity_id', lesson) : own);
    if (error) throw new Error(`in_app_notifications: ${error.message}`);
    return data as Notice[];
  }
  const types = async (user: { id: string }, lesson: string) =>
    (await notices(user, lesson)).map((notice) => notice.notification_type);

  /** Moves one lesson and cancels another; the types each of the two is told. */
  async function moveAndCancel() {
    const [moved, cancelled] = [await newLesson(), await newLesson()];
    await save(moved, { scheduled_at: LATER });
    await save(cancelled, cancel);
    const told = async (user: SeededUser) => [
      ...(await types(user, moved)),
      ...(await types(user, cancelled)),
    ];
    return { student: await told(fx.studentA1), parent: await told(parent) };
  }

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const asParent = { is_student: false, is_parent: true };
    parent = await createSignedInRlsUser(fx.service, 'student', 'parent-a', asParent);
    otherParent = await createSignedInRlsUser(fx.service, 'student', 'parent-b', asParent);
    await setProfile(fx.studentA1, { full_name: 'RLS Child A', parent_id: parent.id });
    await setProfile(fx.studentB1, { full_name: 'RLS Child B', parent_id: otherParent.id });
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    for (const { userId } of [parent, otherParent].filter(Boolean)) {
      const { error } = await fx.service.auth.admin.deleteUser(userId);
      if (error) failures.push(`${userId}: ${error.message}`);
    }
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it.each(TIMES)('%s is told in Warsaw time', async (_when, scheduledAt, warsaw) => {
    const date = new Date(scheduledAt);
    // The app's 24-hour clock is the Polish one: "0:30".
    const clock = formatTime(date, 'pl').padStart(5, '0');
    expect(`${formatLongDate(date, 'en')} at ${clock}`).toBe(warsaw);

    const moved = await newLesson();
    await save(moved, { scheduled_at: scheduledAt });
    const cancelled = await newLesson({ scheduled_at: scheduledAt });
    await save(cancelled, cancel);

    const [move] = await notices(fx.studentA1, moved);
    expect(move.body).toBe(`Your lesson has been moved to ${warsaw}`);
    const [cancellation] = await notices(fx.studentA1, cancelled);
    expect(cancellation.body).toBe(`Your lesson on ${warsaw} has been cancelled`);
  });

  it.each(SAVES)('when %s', async (_what, lesson, change, told) => {
    const id = await newLesson(lesson);
    await save(id, change);
    expect(await types(fx.studentA1, id)).toEqual(told);
    expect(await types(parent, id)).toEqual(told);
  });

  it('a lesson moved and cancelled at once is announced with the time the student knew', async () => {
    const [, known, warsaw] = TIMES[0];
    const lesson = await newLesson({ scheduled_at: known });
    await save(lesson, { ...cancel, scheduled_at: LATER });
    const [notice] = await notices(fx.studentA1, lesson);
    expect(notice.body).toBe(`Your lesson on ${warsaw} has been cancelled`);
  });

  it("the parent reads a notice that names the child, as the app's own copy does", async () => {
    const [, scheduledAt, warsaw] = TIMES[0];
    const data = { guardianFor: 'RLS Child A', lessonDate: warsaw, newDate: warsaw };
    const cancelled = await newLesson({ scheduled_at: scheduledAt });
    await save(cancelled, cancel);
    const moved = await newLesson();
    await save(moved, { scheduled_at: scheduledAt });

    for (const [lesson, type] of [
      [cancelled, 'lesson_cancelled'],
      [moved, 'lesson_rescheduled'],
    ] as const) {
      const { title, body, actionUrl } = guardianInAppContent(type, data);
      expect(await notices(parent, lesson, parent.client)).toEqual([
        { notification_type: type, title, body, action_url: actionUrl },
      ]);
      const [students] = await notices(fx.studentA1, lesson, fx.studentA1.client);
      expect(students.action_url).toBe('/dashboard/lessons');
    }
  });

  it('a child without a name is "Your child"', async () => {
    await setProfile(fx.studentA1, { full_name: ' ' });
    const [cancelled, moved] = [await newLesson(), await newLesson()];
    await save(cancelled, cancel);
    await save(moved, { scheduled_at: LATER });
    await setProfile(fx.studentA1, { full_name: 'RLS Child A' });
    expect((await notices(parent, cancelled))[0].body).toMatch(/^Your child's lesson on /);
    expect((await notices(parent, moved))[0].body).toMatch(/^Your child's lesson has been moved/);
  });

  const BOTH = [...MOVED, ...CANCELLED];
  const open = { is_active: true, deleted_at: null, is_parent: true };

  it.each<[string, 'child' | 'parent', Row, string[], string[]]>([
    ['both accounts are open', 'child', {}, BOTH, BOTH],
    ['the child is deactivated', 'child', { is_active: false }, [], []],
    ['the child is deleted', 'child', deleted, [], []],
    ['the parent is deactivated', 'parent', { is_active: false }, BOTH, []],
    ['the parent is deleted', 'parent', deleted, BOTH, []],
    ['the linked profile is not a parent', 'parent', { is_parent: false }, BOTH, []],
  ])('who is told when %s', async (_state, who, state, student, parents) => {
    const [user, restore] =
      who === 'child' ? [fx.studentA1, { ...open, is_parent: false }] : [parent, open];
    await setProfile(user, state);
    try {
      expect(await moveAndCancel()).toEqual({ student, parent: parents });
    } finally {
      await setProfile(user, restore);
    }
  });

  it.each([
    ['student', 'lesson_rescheduled', { student: CANCELLED, parent: BOTH }],
    ['student', 'lesson_cancelled', { student: MOVED, parent: BOTH }],
    ['parent', 'lesson_rescheduled', { student: BOTH, parent: CANCELLED }],
    ['parent', 'lesson_cancelled', { student: BOTH, parent: MOVED }],
  ])("the %s's own switch for %s decides, and only that one", async (who, type, told) => {
    const user = who === 'parent' ? parent : fx.studentA1;
    const setEnabled = async (enabled: boolean) => {
      const { data, error } = await user.client
        .from('notification_preferences')
        .update({ enabled })
        .match({ profile_id: user.id, notification_type: type })
        .select('id');
      if (error || data.length !== 1) throw new Error(`preference ${type}: ${error?.message}`);
    };
    await setEnabled(false);
    try {
      expect(await moveAndCancel()).toEqual(told);
    } finally {
      await setEnabled(true);
    }
  });

  it("nobody hears about another family's lesson, and one parent hears about each child", async () => {
    // Every lesson above was child A's.
    for (const user of [otherParent, fx.studentB1, fx.teacherA, fx.teacherB]) {
      expect(await notices(user)).toEqual([]);
    }

    await setProfile(fx.studentB1, { parent_id: parent.id });
    await save(fx.lessonB.id, { scheduled_at: LATER });
    expect(await types(fx.studentB1, fx.lessonB.id)).toEqual(MOVED);
    expect((await notices(parent, fx.lessonB.id)).map((notice) => notice.body)).toEqual([
      expect.stringMatching(/^RLS Child B's lesson has been moved to /),
    ]);
    expect(await notices(otherParent)).toEqual([]);
  });
});
