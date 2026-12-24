/**
 * Two rules of the homework list, read from `assignment_list_items`:
 *   1. homework is overdue from the day after its due date (Warsaw calendar),
 *      in the list and on the detail page alike;
 *   2. open homework comes before finished homework, so a new task is on the
 *      first page of a student with a long history.
 *
 * The list decides rule 1 in SQL, the detail page in `calculateAssignmentStatus`.
 * The first test holds the two together for every status and day.
 *
 * @see supabase/migrations/20261224153500_homework_overdue_next_day.sql
 * @see schemas/AssignmentSchema.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { parseAssignmentListParams } from '@/lib/services/assignment-list-params';
import { getAssignmentsList } from '@/lib/services/assignments-list-db';
import { calculateAssignmentStatus, type AssignmentStatus } from '@/schemas/AssignmentSchema';

import { querySync, readRlsDbUrl } from './catalog';
import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from './index';

const STATUSES: AssignmentStatus[] = ['not_started', 'in_progress', 'completed', 'cancelled'];

/** A day of the Warsaw calendar, `offset` days from today, as `YYYY-MM-DD`. */
const warsawDay = (offset: number): string => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());
  const [year, month, day] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
};

/** What the list says about one row at a fixed moment: the view's own SQL with `now()` replaced. */
const listStatusAt = (id: string, moment: string): string => {
  const [{ sql }] = querySync<{ sql: string }>(
    "select pg_get_viewdef('public.assignment_list_items'::regclass) as sql"
  );
  expect(sql).toContain('now()');
  const frozen = sql.replaceAll('now()', `timestamptz '${moment}'`).replace(/;\s*$/, '');
  const rows = querySync<{ effective_status: string }>(
    `select effective_status from (${frozen}) list where id = $1`,
    [id]
  );
  return rows[0].effective_status;
};

describeIfRls('homework list — what is overdue and what comes first', () => {
  let fx: TwoTeacherFixture;

  const give = async (rows: { title: string; status: string; due_date: string | null }[]) => {
    const { data, error } = await fx.service
      .from('assignments')
      .insert(
        rows.map((row) => ({ ...row, teacher_id: fx.teacherA.id, student_id: fx.studentA1.id }))
      )
      .select('id');
    if (error) throw new Error(`seed failed: ${error.message}`);
    return data.map((row) => row.id as string);
  };
  /** The student's homework page, as the app reads it for them. */
  const studentPage = async () => {
    await actAs(fx.studentA1);
    return getAssignmentsList(fx.studentA1.id, 'student', parseAssignmentListParams({}));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterEach(async () => {
    const { error } = await fx.service
      .from('assignments')
      .delete()
      .eq('teacher_id', fx.teacherA.id);
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  });

  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each([
    ['yesterday', -1, 'overdue'],
    ['today', 0, null],
    ['tomorrow', 1, null],
  ])('due %s: the list and the detail page say the same', async (_when, offset, late) => {
    const due = warsawDay(offset);
    const ids = await give(STATUSES.map((status) => ({ title: status, status, due_date: due })));
    const { data } = await fx.service
      .from('assignment_list_items')
      .select('id, effective_status')
      .in('id', ids);
    const inList = STATUSES.map(
      (_, i) => data?.find((row) => row.id === ids[i])?.effective_status as string
    );
    expect(inList).toEqual([
      late ?? 'not_started',
      late ?? 'in_progress',
      'completed',
      'cancelled',
    ]);
    expect(STATUSES.map((status) => calculateAssignmentStatus(due, status))).toEqual(inList);
  });

  // For most of the day Warsaw and UTC agree on the date, so the test above
  // cannot tell them apart. This one can, at any hour.
  (readRlsDbUrl() ? it : it.skip).each([
    ['in winter', '2026-12-24', '2026-12-24T22:59:59Z', '2026-12-24T23:00:00Z'],
    ['in summer', '2026-07-15', '2026-07-15T21:59:59Z', '2026-07-15T22:00:00Z'],
  ])('%s the list turns at midnight in Warsaw', async (_when, due, lastMoment, next) => {
    const [id] = await give([{ title: 'midnight', status: 'not_started', due_date: due }]);
    expect(listStatusAt(id, lastMoment)).toBe('not_started');
    expect(listStatusAt(id, next)).toBe('overdue');
  });

  it('homework without a due date is never overdue', async () => {
    await give([{ title: 'no date', status: 'not_started', due_date: null }]);
    expect((await studentPage()).rows.map((row) => row.effectiveStatus)).toEqual(['not_started']);
  });

  it('lists overdue, then open, then finished homework', async () => {
    await give([
      { title: 'finished long ago', status: 'completed', due_date: '2020-01-01' },
      { title: 'cancelled long ago', status: 'cancelled', due_date: '2020-01-02' },
      { title: 'open, no date', status: 'not_started', due_date: null },
      { title: 'open, next week', status: 'in_progress', due_date: warsawDay(7) },
      { title: 'open, today', status: 'not_started', due_date: warsawDay(0) },
      { title: 'late', status: 'not_started', due_date: warsawDay(-3) },
    ]);
    expect((await studentPage()).rows.map((row) => row.title)).toEqual([
      'late',
      'open, today',
      'open, next week',
      'open, no date',
      'finished long ago',
      'cancelled long ago',
    ]);
  });

  it('shows new homework on the first page of a student with 55 finished items', async () => {
    await give([
      ...Array.from({ length: 55 }, (_, i) => ({
        title: `finished ${i}`,
        status: 'completed',
        due_date: '2020-01-01',
      })),
      { title: 'new homework', status: 'not_started', due_date: warsawDay(7) },
    ]);
    const page = await studentPage();
    expect(page.total).toBe(56);
    expect(page.rows).toHaveLength(50);
    expect(page.rows[0].title).toBe('new homework');
  });
});
