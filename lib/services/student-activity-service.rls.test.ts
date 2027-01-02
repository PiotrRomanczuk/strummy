/**
 * The nightly job that moves students between "active" and "archived", on the
 * real database: which lessons count, where the 28-day window ends, and that a
 * second run changes nothing. What the job does when a query fails is in
 * __tests__/student-activity-service.test.ts.
 *
 * The job reads every student of the database. Here its client is the real
 * service client limited to this suite's students, so a run against the shared
 * dev stack leaves everyone else's status alone.
 *
 * At the end, the same rules for one student at a time: two helpers that no
 * screen or job calls yet.
 *
 * @see lib/services/student-activity-service.ts
 * @see lib/services/student-activity-helpers.ts
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

import {
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  RLS_EMAIL_DOMAIN,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { getStudentActivityInfo, updateSingleStudentStatus } from './student-activity-helpers';
import { updateStudentActivityStatus } from './student-activity-service';

const studentIds: string[] = [];
/** Runs between the job's read of the students and its first write. */
let meanwhile: (() => Promise<void>) | null = null;

/** The job, with the real service client limited to this suite's students. */
const runJob = (ids: string[] = studentIds) => {
  const db = createServiceClient();
  const client = {
    rpc: db.rpc.bind(db),
    from: (table: string) => {
      const query = db.from(table);
      if (table !== 'profiles') return query;
      return {
        select: (columns: string) => {
          const mine = query.select(columns).in('id', ids);
          return {
            eq: (column: string, value: boolean) => ({
              in: async (status: string, values: string[]) => {
                const read = await mine.eq(column, value).in(status, values);
                await meanwhile?.();
                return read;
              },
            }),
          };
        },
      };
    },
  };
  return updateStudentActivityStatus(client as never);
};

type Status = 'active' | 'archived';
type LessonStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
/** `hours` from now: negative is the past. */
type Lesson = { hours: number; status: LessonStatus; isDeleted?: boolean; withTeacherB?: boolean };
type Case = [name: string, from: Status, lessons: Lesson[], to: Status];

const DAY = 24;
const WINDOW = 28 * DAY;
const LONG_AGO = '2025-01-01T00:00:00+00:00';
const EMPTY_RUN = {
  processed: 0,
  activatedCount: 0,
  deactivatedCount: 0,
  failed: 0,
  activated: [],
  deactivated: [],
};

/** Two hours either side of the edge: a clock change inside the window moves it by one. */
const CASES: Case[] = [
  ['no lesson at all', 'active', [], 'archived'],
  ['held just inside 28 days', 'active', [{ hours: 2 - WINDOW, status: 'COMPLETED' }], 'active'],
  [
    'held just over 28 days ago',
    'active',
    [{ hours: -2 - WINDOW, status: 'COMPLETED' }],
    'archived',
  ],
  [
    'an old lesson and a recent one',
    'active',
    [
      { hours: -200 * DAY, status: 'COMPLETED' },
      { hours: -5 * DAY, status: 'COMPLETED' },
    ],
    'active',
  ],
  [
    'only a lesson booked for later',
    'active',
    [{ hours: 60 * DAY, status: 'SCHEDULED' }],
    'active',
  ],
  ['back: held yesterday', 'archived', [{ hours: -DAY, status: 'COMPLETED' }], 'active'],
  ['back: booked for tomorrow', 'archived', [{ hours: DAY, status: 'SCHEDULED' }], 'active'],
  ['booked, then cancelled', 'archived', [{ hours: DAY, status: 'CANCELLED' }], 'archived'],
  ['cancelled last week', 'active', [{ hours: -7 * DAY, status: 'CANCELLED' }], 'archived'],
  [
    'booked, then deleted',
    'archived',
    [{ hours: DAY, status: 'SCHEDULED', isDeleted: true }],
    'archived',
  ],
  [
    'held last week, then deleted',
    'active',
    [{ hours: -7 * DAY, status: 'COMPLETED', isDeleted: true }],
    'archived',
  ],
  [
    'yesterday, never confirmed as held',
    'active',
    [{ hours: -DAY, status: 'SCHEDULED' }],
    'archived',
  ],
  [
    'long over with one teacher, booked with another',
    'active',
    [
      { hours: -90 * DAY, status: 'COMPLETED' },
      { hours: 3 * DAY, status: 'SCHEDULED', withTeacherB: true },
    ],
    'active',
  ],
];

describeIfRls('updateStudentActivityStatus on the real database', () => {
  let fx: TwoTeacherFixture;
  let firstRun: Awaited<ReturnType<typeof updateStudentActivityStatus>>;
  const studentOf = new Map<string, string>();
  const personOf = new Map<string, { id: string; email: string; full_name: string }>();
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

  const seedCase = async ([name, from, lessons]: Case) => {
    const person = {
      full_name: `RLS status ${name}`,
      email: `rls-status-${randomUUID()}@${RLS_EMAIL_DOMAIN}`,
    };
    const id = await seedRow(fx.service, 'profiles', {
      ...person,
      is_shadow: true,
      is_student: true,
      student_status: from,
      status_changed_at: LONG_AGO,
    });
    studentOf.set(name, id);
    studentIds.push(id);
    personOf.set(id, { id, ...person });
    const lessonIds: string[] = [];
    for (const lesson of lessons) {
      const lessonId = await seedRow(fx.service, 'lessons', {
        teacher_id: lesson.withTeacherB ? fx.teacherB.id : fx.teacherA.id,
        student_id: id,
        status: lesson.status,
        scheduled_at: hoursFromNow(lesson.hours),
        deleted_at: lesson.isDeleted ? hoursFromNow(0) : null,
      });
      lessonIds.push(lessonId);
    }
    return lessonIds;
  };
  const storedStatus = async (id: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('student_status, status_changed_at')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data as { student_status: Status; status_changed_at: string };
  };
  const profileOf = (name: string) => storedStatus(studentOf.get(name) ?? '');
  const history = async (ids: string[] = studentIds) => {
    const { data, error } = await fx.service
      .from('user_history')
      .select('profile_id, changed_by, change_type, previous_data, new_data, notes')
      .in('profile_id', ids);
    if (error) throw new Error(error.message);
    return data;
  };
  const idsMovedTo = (to: Status) =>
    CASES.filter(([, from, , after]) => from !== after && after === to)
      .map(([name]) => studentOf.get(name))
      .sort();
  /** In the order of the ids: the job takes the students as the database gives them. */
  const byId = <T extends { id: string }>(rows: T[]) =>
    [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
  const peopleMovedTo = (to: Status) => idsMovedTo(to).map((id) => personOf.get(id ?? ''));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const testCase of CASES) await seedCase(testCase);
    firstRun = await runJob();
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Shadow profiles have no account to go with; their lessons, links and history cascade.
    await cleanUpAll(fx, [], async () => {
      const { error } = await fx.service.from('profiles').delete().in('id', studentIds);
      if (error) throw new Error(error.message);
    });
  });

  it.each(CASES)('%s: %s', async (name, _from, _lessons, to) => {
    expect((await profileOf(name)).student_status).toBe(to);
  });

  it('reports exactly the students it moved, with name and address', () => {
    expect({
      ...firstRun,
      activated: byId(firstRun.activated),
      deactivated: byId(firstRun.deactivated),
    }).toEqual({
      processed: CASES.length,
      activatedCount: idsMovedTo('active').length,
      deactivatedCount: idsMovedTo('archived').length,
      failed: 0,
      activated: peopleMovedTo('active'),
      deactivated: peopleMovedTo('archived'),
    });
  });

  it('reports an empty run when there is no student to look at', async () => {
    expect(await runJob([])).toEqual(EMPTY_RUN);
  });

  it('writes one history entry per move, made by no person', async () => {
    const rows = await history();
    expect(rows.map((row) => row.profile_id).sort()).toEqual(
      [...idsMovedTo('active'), ...idsMovedTo('archived')].sort()
    );
    const entryOf = (name: string) => rows.find((row) => row.profile_id === studentOf.get(name));
    expect(entryOf('back: held yesterday')).toEqual({
      profile_id: studentOf.get('back: held yesterday'),
      changed_by: null,
      change_type: 'status_changed',
      previous_data: { student_status: 'archived' },
      new_data: { student_status: 'active' },
      notes:
        'Automatic status update: archived → active. ' +
        'Recent lesson (28d): true. Future lesson scheduled: false.',
    });
    expect(entryOf('no lesson at all')).toMatchObject({
      previous_data: { student_status: 'active' },
      new_data: { student_status: 'archived' },
      notes:
        'Automatic status update: active → archived. ' +
        'Recent lesson (28d): false. Future lesson scheduled: false.',
    });
  });

  it('dates the change, and only for a student who was moved', async () => {
    const changedAt = async (name: string) => (await profileOf(name)).status_changed_at;
    expect(Date.parse(await changedAt('no lesson at all'))).toBeGreaterThan(Date.now() - 600_000);
    expect(await changedAt('only a lesson booked for later')).toBe(LONG_AGO);
  });

  it('archiving does not end the collaboration', async () => {
    const { data } = await fx.service
      .from('teacher_student_links')
      .select('ended_at')
      .eq('student_id', studentOf.get('held just over 28 days ago'));
    expect(data).toEqual([{ ended_at: null }]);
  });

  it('a second run moves nobody and adds no history', async () => {
    const before = await history();
    const again = await runJob();
    expect(again).toEqual({ ...EMPTY_RUN, processed: CASES.length });
    expect(await history()).toHaveLength(before.length);
  });

  it('a status somebody changes while the job runs is kept, and is not the job’s change', async () => {
    const id = studentOf.get('booked, then cancelled') ?? '';
    const setStatus = (student_status: Status) =>
      updateRow(fx.service, 'profiles', id, { student_status, status_changed_at: LONG_AGO });
    // Read as active with no lesson that counts, so the job wants to archive;
    // meanwhile a teacher archives the student by hand.
    await setStatus('active');
    const before = await history();
    meanwhile = () => setStatus('archived');
    try {
      const run = await runJob();
      expect(run).toEqual({ ...EMPTY_RUN, processed: CASES.length });
    } finally {
      meanwhile = null;
    }
    expect(await profileOf('booked, then cancelled')).toEqual({
      student_status: 'archived',
      status_changed_at: LONG_AGO,
    });
    expect(await history()).toHaveLength(before.length);
  });

  describe('set_student_status_with_history', () => {
    const call = (db: TwoTeacherFixture['service'], from: Status, to: Status) =>
      db.rpc('set_student_status_with_history', {
        p_student_id: studentOf.get('back: held yesterday'),
        p_from: from,
        p_to: to,
        p_notes: 'RLS status',
      });

    it('writes neither the status nor the history when the status is another one', async () => {
      const before = [await profileOf('back: held yesterday'), (await history()).length];
      expect(await call(fx.service, 'archived', 'active')).toMatchObject({
        data: false,
        error: null,
      });
      expect([await profileOf('back: held yesterday'), (await history()).length]).toEqual(before);
    });

    it('is the service role’s alone', async () => {
      const env = readRlsEnv()!;
      const anonymous = createClient(env.supabaseUrl, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const before = [await profileOf('back: held yesterday'), (await history()).length];
      for (const db of [anonymous, fx.studentA1.client, fx.teacherA.client]) {
        expect((await call(db, 'active', 'archived')).error?.code).toBe('42501');
      }
      expect([await profileOf('back: held yesterday'), (await history()).length]).toEqual(before);
    });
  });

  describe('one student at a time (no caller yet)', () => {
    const LAPSED = 'one: held just over 28 days ago';
    const RETURNING = 'one: booked in ten days';
    const CURRENT = 'one: held just inside 28 days';
    const NOT_A_STUDENT = { updated: false, previousStatus: null, newStatus: null };

    /** The one lesson of each that counts. */
    let lapsedLesson: string;
    let returningLesson: string;

    beforeAll(async () => {
      [lapsedLesson] = await seedCase([
        LAPSED,
        'active',
        [
          { hours: -2 - WINDOW, status: 'COMPLETED' },
          // None of these keeps a student active.
          { hours: -7 * DAY, status: 'COMPLETED', isDeleted: true },
          { hours: -DAY, status: 'SCHEDULED' },
          { hours: DAY, status: 'SCHEDULED', isDeleted: true },
          { hours: DAY, status: 'CANCELLED' },
        ],
        'archived',
      ]);
      [returningLesson] = await seedCase([
        RETURNING,
        'archived',
        [
          { hours: 10 * DAY, status: 'SCHEDULED' },
          { hours: 20 * DAY, status: 'SCHEDULED' },
        ],
        'active',
      ]);
      await seedCase([
        CURRENT,
        'active',
        [
          { hours: 2 - WINDOW, status: 'COMPLETED' },
          { hours: -200 * DAY, status: 'COMPLETED' },
        ],
        'active',
      ]);
    });

    const idOf = (name: string) => studentOf.get(name) ?? '';
    const lessonDate = async (id: string) => {
      const { data, error } = await fx.service
        .from('lessons')
        .select('scheduled_at')
        .eq('id', id)
        .single();
      if (error) throw new Error(error.message);
      return data.scheduled_at as string;
    };

    it('getStudentActivityInfo: dates, whole days since the last lesson, and what should change', async () => {
      expect(await getStudentActivityInfo(idOf(LAPSED))).toEqual({
        studentStatus: 'active',
        lastCompletedLessonDate: await lessonDate(lapsedLesson),
        nextScheduledLessonDate: null,
        daysSinceLastLesson: 28,
        shouldBeInactive: true,
        shouldBeActive: false,
      });
      expect(await getStudentActivityInfo(idOf(RETURNING))).toEqual({
        studentStatus: 'archived',
        lastCompletedLessonDate: null,
        nextScheduledLessonDate: await lessonDate(returningLesson),
        daysSinceLastLesson: null,
        shouldBeInactive: false,
        shouldBeActive: true,
      });
    });

    it('getStudentActivityInfo: nothing about a person who is not a student', async () => {
      expect(await getStudentActivityInfo(fx.teacherA.id)).toEqual({
        studentStatus: null,
        lastCompletedLessonDate: null,
        nextScheduledLessonDate: null,
        daysSinceLastLesson: null,
        shouldBeInactive: false,
        shouldBeActive: false,
      });
    });

    it.each<[string, Status, Status]>([
      [LAPSED, 'active', 'archived'],
      [RETURNING, 'archived', 'active'],
    ])('updateSingleStudentStatus, %s: %s becomes %s, with history', async (name, from, to) => {
      expect(await updateSingleStudentStatus(idOf(name))).toEqual({
        updated: true,
        previousStatus: from,
        newStatus: to,
      });
      const stored = await profileOf(name);
      expect(stored.student_status).toBe(to);
      expect(Date.parse(stored.status_changed_at)).toBeGreaterThan(Date.now() - 600_000);
      expect(await history([idOf(name)])).toEqual([
        {
          profile_id: idOf(name),
          changed_by: null,
          change_type: 'status_changed',
          previous_data: { student_status: from },
          new_data: { student_status: to },
          notes: `Activity-based status update: ${from} → ${to}`,
        },
      ]);
    });

    it('updateSingleStudentStatus writes nothing when the status is right already', async () => {
      expect(await updateSingleStudentStatus(idOf(CURRENT))).toEqual({
        updated: false,
        previousStatus: 'active',
        newStatus: 'active',
      });
      expect(await profileOf(CURRENT)).toEqual({
        student_status: 'active',
        status_changed_at: LONG_AGO,
      });
      expect(await history([idOf(CURRENT)])).toEqual([]);
    });

    it('updateSingleStudentStatus leaves a person who is not a student', async () => {
      const stored = async () => [
        await storedStatus(fx.teacherA.id),
        await history([fx.teacherA.id]),
      ];
      // Active without a lesson as a student: a student like this would be archived.
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { student_status: 'active' });
      const before = await stored();
      expect(await updateSingleStudentStatus(fx.teacherA.id)).toEqual(NOT_A_STUDENT);
      expect(await stored()).toEqual(before);
    });
  });
});
