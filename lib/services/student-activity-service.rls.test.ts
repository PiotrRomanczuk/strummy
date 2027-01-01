/**
 * The nightly job that moves students between "active" and "archived", on the
 * real database: which lessons count, where the 28-day window ends, and that a
 * second run changes nothing. The unit suite scripts each query's answer, so a
 * job that counted deleted or cancelled lessons would pass there.
 *
 * The job reads every student of the database. Here its client is the real
 * service client limited to this suite's students, so a run against the shared
 * dev stack leaves everyone else's status alone.
 *
 * @see lib/services/student-activity-service.ts
 */
import '@/tests/helpers/no-log-persist';

import { createClient } from '@supabase/supabase-js';

import {
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { updateStudentActivityStatus } from './student-activity-service';

const studentIds: string[] = [];
/** Runs between the job's read of the students and its first write. */
let meanwhile: (() => Promise<void>) | null = null;

/** The job, with the real service client limited to this suite's students. */
const runJob = () => {
  const db = createServiceClient();
  const client = {
    rpc: db.rpc.bind(db),
    from: (table: string) => {
      const query = db.from(table);
      if (table !== 'profiles') return query;
      return {
        select: (columns: string) => {
          const mine = query.select(columns).in('id', studentIds);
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
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

  const seedCase = async ([name, from, lessons]: Case) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS status ${name}`,
      is_shadow: true,
      is_student: true,
      student_status: from,
      status_changed_at: LONG_AGO,
    });
    studentOf.set(name, id);
    studentIds.push(id);
    for (const lesson of lessons) {
      await seedRow(fx.service, 'lessons', {
        teacher_id: lesson.withTeacherB ? fx.teacherB.id : fx.teacherA.id,
        student_id: id,
        status: lesson.status,
        scheduled_at: hoursFromNow(lesson.hours),
        deleted_at: lesson.isDeleted ? hoursFromNow(0) : null,
      });
    }
  };
  const profileOf = async (name: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('student_status, status_changed_at')
      .eq('id', studentOf.get(name))
      .single();
    if (error) throw new Error(error.message);
    return data as { student_status: Status; status_changed_at: string };
  };
  const history = async () => {
    const { data, error } = await fx.service
      .from('user_history')
      .select('profile_id, changed_by, change_type, previous_data, new_data')
      .in('profile_id', studentIds);
    if (error) throw new Error(error.message);
    return data;
  };
  const idsMovedTo = (to: Status) =>
    CASES.filter(([, from, , after]) => from !== after && after === to)
      .map(([name]) => studentOf.get(name))
      .sort();
  const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const testCase of CASES) await seedCase(testCase);
    firstRun = await runJob();
  }, 60_000);

  afterAll(async () => {
    // Shadow profiles have no account to go with; their lessons, links and history cascade.
    if (studentIds.length > 0) {
      await fx.service.from('profiles').delete().in('id', studentIds);
    }
    await fx?.cleanup();
  });

  it.each(CASES)('%s: %s', async (name, _from, _lessons, to) => {
    expect((await profileOf(name)).student_status).toBe(to);
  });

  it('reports exactly the students it moved', () => {
    expect(firstRun.processed).toBe(CASES.length);
    expect(idsOf(firstRun.activated)).toEqual(idsMovedTo('active'));
    expect(idsOf(firstRun.deactivated)).toEqual(idsMovedTo('archived'));
    expect(firstRun.activatedCount).toBe(idsMovedTo('active').length);
    expect(firstRun.deactivatedCount).toBe(idsMovedTo('archived').length);
  });

  it('writes one history entry per move, made by no person', async () => {
    const rows = await history();
    expect(rows.map((row) => row.profile_id).sort()).toEqual(
      [...idsMovedTo('active'), ...idsMovedTo('archived')].sort()
    );
    const back = rows.find((row) => row.profile_id === studentOf.get('back: held yesterday'));
    expect(back).toMatchObject({
      changed_by: null,
      change_type: 'status_changed',
      previous_data: { student_status: 'archived' },
      new_data: { student_status: 'active' },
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
    expect(again).toMatchObject({
      processed: CASES.length,
      activatedCount: 0,
      deactivatedCount: 0,
      activated: [],
      deactivated: [],
    });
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
      expect(run).toMatchObject({ processed: CASES.length, deactivatedCount: 0, deactivated: [] });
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
});
