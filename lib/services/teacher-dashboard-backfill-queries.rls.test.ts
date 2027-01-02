/**
 * The follow-up lists of the teacher's start page on a real database: overdue
 * homework, students who stopped practising, the lessons of this week.
 *
 * Which practice counts is in lib/testing/rls/teacher-dashboard-practice.rls.test.ts,
 * who can practise at all in teacher-dashboard-accounts.rls.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import { logger } from '@/lib/logger';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';

import {
  getAtRiskStudents,
  getOverdueAssignments,
  getWeekDensity,
} from './teacher-dashboard-backfill-queries';

const DAY = 86_400_000;
// A whole second: the database writes a fraction without its last zeros.
const now = new Date(Math.floor(Date.now() / 1000) * 1000);
/** As the database writes a moment down. */
const ago = (days: number) =>
  new Date(now.getTime() - days * DAY).toISOString().replace('.000Z', '+00:00');
/** The due date of homework is a day, without an hour. */
const dayOf = (moment: string) => moment.slice(0, 10);
const FAILED = { error: 'request failed by the test' };

describeIfRls('teacher dashboard: follow-up lists', () => {
  let fx: TwoTeacherFixture;
  const others: Awaited<ReturnType<typeof createRlsUser>>[] = [];
  const warn = jest.spyOn(logger, 'warn');
  /**
   * Runs `read` while `user` has other flags. As an admin, teacher A may read everybody's
   * rows: then only the query's own filter keeps another teacher's rows out.
   */
  const withFlags = async <T>(
    user: { id: string },
    [flags, before]: [Record<string, boolean>, Record<string, boolean>],
    read: () => Promise<T>
  ) => {
    await updateRow(fx.service, 'profiles', user.id, flags);
    try {
      return await read();
    } finally {
      await updateRow(fx.service, 'profiles', user.id, before);
    }
  };
  const asAdminToo = <T>(read: () => Promise<T>) =>
    withFlags(fx.teacherA, [{ is_admin: true }, { is_admin: false }], read);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);
  beforeEach(async () => {
    warn.mockClear();
    await actAs(fx.teacherA);
  });
  afterAll(async () => {
    if (fx) await cleanUpAll(fx, others);
  });

  describe('getOverdueAssignments', () => {
    const give = (title: string, values: Record<string, unknown> = {}) =>
      seedRow(fx.service, 'assignments', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title,
        status: 'not_started',
        due_date: dayOf(ago(1)),
        ...values,
      });
    const clear = async () => {
      const { error } = await fx.service
        .from('assignments')
        .delete()
        .in('teacher_id', [fx.teacherA.id, fx.teacherB.id]);
      if (error) throw new Error(error.message);
    };
    const titles = async (limit?: number) =>
      (await getOverdueAssignments(fx.teacherA.id, now, limit)).map((row) => row.title);

    afterEach(clear);

    it('lists open homework past its due date, and nothing else, also for an admin who teaches', async () => {
      for (const status of ['not_started', 'in_progress', 'overdue', 'completed', 'cancelled']) {
        await give(status, { status });
      }
      await give('no due date', { due_date: null });
      await give('due today', { due_date: dayOf(ago(0)) });
      await give('due tomorrow', { due_date: dayOf(ago(-1)) });
      await give('deleted', { deleted_at: ago(0) });
      await give('of another teacher', { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id });

      const open = ['in_progress', 'not_started', 'overdue'];
      expect((await titles(50)).sort()).toEqual(open);
      expect((await asAdminToo(() => titles(50))).sort()).toEqual(open);
    });

    it('shows the four that wait longest, longest first', async () => {
      for (const days of [3, 9, 1, 7, 5])
        await give(`${days} days late`, { due_date: dayOf(ago(days)) });

      const order = [9, 7, 5, 3, 1].map((days) => `${days} days late`);
      expect(await titles()).toEqual(order.slice(0, 4));
      expect(await titles(5)).toEqual(order);
    });

    it('gives the homework, its due date and the student', async () => {
      const id = await give('Scales', { due_date: dayOf(ago(2)) });
      const { data } = await fx.service
        .from('profiles')
        .select('full_name')
        .eq('id', fx.studentA1.id)
        .single();
      const row = {
        id,
        title: 'Scales',
        dueDate: dayOf(ago(2)),
        studentName: data?.full_name,
        studentEmail: fx.studentA1.email,
      };
      expect(row.studentName).toEqual(expect.any(String));
      expect(await getOverdueAssignments(fx.teacherA.id, now)).toEqual([row]);

      await updateRow(fx.service, 'profiles', fx.studentA1.id, { full_name: null });
      try {
        expect(await getOverdueAssignments(fx.teacherA.id, now)).toEqual([
          { ...row, studentName: null },
        ]);
      } finally {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { full_name: data?.full_name });
      }
    });

    // The fixture's student is a demo account: a teacher who is not one cannot read the profile.
    it('keeps the homework, without name and address, when the student is hidden', async () => {
      const id = await give('Scales');
      const read = () => getOverdueAssignments(fx.teacherA.id, now);

      expect(
        await withFlags(fx.teacherA, [{ is_development: false }, { is_development: true }], read)
      ).toEqual([
        { id, title: 'Scales', dueDate: dayOf(ago(1)), studentName: null, studentEmail: null },
      ]);
    });

    it('shows another teacher none of it, even when they ask by id', async () => {
      await give('Scales');
      expect(await titles()).toEqual(['Scales']);

      await actAs(fx.teacherB);
      expect(await titles()).toEqual([]);
    });

    it('is empty, with a warning, when the homework cannot be read', async () => {
      await give('Scales');

      expect(await withFailingRequest({ table: 'assignments' }, () => titles())).toEqual([]);
      expect(warn).toHaveBeenCalledWith('[teacher-dashboard] overdue assignments error', FAILED);
    });
  });

  describe('getAtRiskStudents', () => {
    /** Days since the last practice of each student; null = never practised. */
    const GAPS = [12, 40, null, 9, 25, 15];
    const LABELS = GAPS.map((gap) => (gap === null ? 'never' : `${gap} days`));
    const people = new Map<string, { id: string; email: string }>();
    const labelled = (rows: Awaited<ReturnType<typeof getAtRiskStudents>>) =>
      rows.map((row) => LABELS.find((label) => people.get(label)?.id === row.studentId));

    beforeAll(async () => {
      const song = await fx.seedSong('follow-up');
      for (const [i, gap] of GAPS.entries()) {
        const user = await createRlsUser(fx.service, 'student', `follow-${i}-${now.getTime()}`);
        others.push(user);
        people.set(LABELS[i], user);
        await updateRow(fx.service, 'profiles', user.id, {
          created_at: ago(90),
          full_name: LABELS[i],
        });
        const link = await fx.service.rpc('ensure_teacher_student_link', {
          p_teacher_id: fx.teacherA.id,
          p_student_id: user.id,
        });
        if (link.error) throw new Error(`link: ${link.error.message}`);
        await seedRow(fx.service, 'student_repertoire', {
          student_id: user.id,
          song_id: song,
          last_practiced_at: gap === null ? null : ago(gap),
        });
      }
    }, 60_000);

    it('puts those who never practised first, then the longest gap; five at most', async () => {
      const order = ['never', '40 days', '25 days', '15 days', '12 days', '9 days'];
      expect(labelled(await getAtRiskStudents(fx.teacherA.id, now))).toEqual(order.slice(0, 5));
      expect(labelled(await getAtRiskStudents(fx.teacherA.id, now, 6))).toEqual(order);
    });

    it('gives who it is and since when; never is null, not a number of days', async () => {
      await updateRow(fx.service, 'profiles', people.get('40 days')!.id, { full_name: null });

      expect(await getAtRiskStudents(fx.teacherA.id, now, 2)).toEqual([
        {
          studentId: people.get('never')!.id,
          name: 'never',
          email: people.get('never')!.email,
          lastPracticedAt: null,
          daysSincePractice: null,
        },
        {
          studentId: people.get('40 days')!.id,
          name: null,
          email: people.get('40 days')!.email,
          lastPracticedAt: ago(40),
          daysSincePractice: 40,
        },
      ]);
    });

    it('counts from the newest practice: a song, or a session without a song', async () => {
      const [newerSession, newerSong] = [people.get('40 days')!, people.get('9 days')!];
      const practised = [
        { student: newerSession, session: 20, newest: 20 },
        { student: newerSong, session: 30, newest: 9 },
        // Has no song at all.
        { student: fx.studentA1, session: 18, newest: 18 },
      ];
      const sessions: string[] = [];
      try {
        for (const { student, session } of practised) {
          sessions.push(
            await seedRow(fx.service, 'practice_sessions', {
              student_id: student.id,
              duration_minutes: 30,
              created_at: ago(session),
            })
          );
        }
        const rows = await getAtRiskStudents(fx.teacherA.id, now, 50);

        for (const { student, newest } of practised) {
          expect(rows.find((row) => row.studentId === student.id)).toMatchObject({
            lastPracticedAt: ago(newest),
            daysSincePractice: newest,
          });
        }
      } finally {
        const { error } = await fx.service.from('practice_sessions').delete().in('id', sessions);
        if (error) throw new Error(error.message);
      }
    });

    it('shows another teacher none of them, even when they ask by id', async () => {
      await actAs(fx.teacherB);

      expect(await getAtRiskStudents(fx.teacherA.id, now)).toEqual([]);
      expect(await getAtRiskStudents(fx.teacherB.id, now)).toEqual([]);
    });

    it('is empty, with a warning, when the students cannot be read', async () => {
      const read = () => getAtRiskStudents(fx.teacherA.id, now);

      expect(await withFailingRequest({ table: 'profiles' }, read)).toEqual([]);
      expect(warn).toHaveBeenCalledWith('[teacher-dashboard-backfill] at-risk error', FAILED);
    });
  });

  describe('getWeekDensity', () => {
    // A week of its own, far from the fixture's lessons; the week is counted in local time.
    const wednesday = new Date(2031, 4, 14, 10);
    const at = (day: number, hour: number, minute = 0) =>
      new Date(2031, 4, day, hour, minute).toISOString();
    const week = (counts: number[]) =>
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((weekday, i) => ({
        weekday,
        count: counts[i],
        date: `2031-05-${12 + i}`,
        isToday: weekday === 'Wed',
      }));
    const plan = (scheduled_at: string, values: Record<string, unknown> = {}) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS week',
        scheduled_at,
        ...values,
      });

    beforeAll(async () => {
      await plan(at(11, 23, 59)); // Sunday of the week before
      await plan(at(12, 0)); // Monday, the first minute
      await plan(at(12, 15), { status: 'COMPLETED' });
      await plan(at(14, 9), { status: 'SCHEDULED' });
      await plan(at(14, 11), { status: 'CANCELLED' });
      await plan(at(15, 11), { deleted_at: now.toISOString() });
      await plan(at(16, 11), { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id });
      await plan(at(18, 23, 59)); // Sunday, the last minute
      await plan(at(19, 0)); // Monday of the week after
    }, 60_000);

    it('counts this teacher’s lessons of Monday to Sunday, cancelled and deleted ones out', async () => {
      const read = () => getWeekDensity(fx.teacherA.id, wednesday);

      expect(await read()).toEqual(week([2, 0, 1, 0, 0, 0, 1]));
      expect(await asAdminToo(read)).toEqual(week([2, 0, 1, 0, 0, 0, 1]));
    });

    it('Sunday still belongs to the week that began on Monday', async () => {
      const sunday = new Date(2031, 4, 18, 22);
      const days = await getWeekDensity(fx.teacherA.id, sunday);

      expect(days.map((day) => day.date)).toEqual(week([]).map((day) => day.date));
      expect(days.filter((day) => day.isToday).map((day) => day.weekday)).toEqual(['Sun']);
    });

    it('shows an empty week, with a warning, when the lessons cannot be read', async () => {
      const read = () => getWeekDensity(fx.teacherA.id, wednesday);

      expect(await withFailingRequest({ table: 'lessons' }, read)).toEqual(
        week([0, 0, 0, 0, 0, 0, 0])
      );
      expect(warn).toHaveBeenCalledWith('[teacher-dashboard-backfill] week density error', FAILED);
    });
  });
});
