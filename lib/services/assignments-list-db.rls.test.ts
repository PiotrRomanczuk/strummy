/**
 * The assignments list query on the real dev database (`assignment_list_items`,
 * a security-invoker view): role scope, tab / status / search filters, counts,
 * needs-attention ordering and paging past the old 500-row in-memory cap.
 *
 * @see lib/services/assignments-list-db.ts
 * @see supabase/migrations/20261209120500_assignment_list_items_view.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getAssignmentsList } from './assignments-list-db';
import { parseAssignmentListParams } from './assignment-list-params';

const params = (raw: Record<string, string> = {}) => parseAssignmentListParams(raw);

describeIfRls('assignments list query — in the database, on the real dev stack', () => {
  let fx: TwoTeacherFixture;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const createdIds: string[] = [];

  const insert = async (rows: Array<Record<string, unknown>>) => {
    const { data, error } = await fx.service.from('assignments').insert(rows).select('id');
    if (error) throw new Error(error.message);
    createdIds.push(...(data ?? []).map((r) => (r as { id: string }).id));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // One bulk insert: every row names every column, or PostgREST sends null.
    const mine = {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      status: 'not_started',
      due_date: null as string | null,
    };
    const future = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    const open = Array.from({ length: 52 }, (_, i) => ({
      ...mine,
      title: `Open ${String(i).padStart(2, '0')} ${token}`,
      due_date: i % 2 ? future : null,
    }));
    await insert([
      ...open,
      { ...mine, title: `Late A ${token}`, due_date: '2020-01-02' },
      { ...mine, title: `Late B ${token}`, due_date: '2020-01-01', status: 'in_progress' },
      { ...mine, title: `Done 100% ${token}`, due_date: '2020-01-01', status: 'completed' },
      { ...mine, title: `Dropped ${token}`, status: 'cancelled', due_date: null },
      {
        ...mine,
        teacher_id: fx.teacherB.id,
        student_id: fx.studentB1.id,
        title: `Other teacher ${token}`,
      },
    ]);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('assignments').delete().in('id', createdIds);
    await fx.cleanup();
  });

  it('counts by effective status and pages the open tab, overdue first', async () => {
    await actAs(fx.teacherA);
    const page1 = await getAssignmentsList(fx.teacherA.id, 'teacher', params({ tab: 'open' }));
    expect(page1.counts).toMatchObject({
      all: 56,
      overdue: 2,
      not_started: 52,
      completed: 1,
      cancelled: 1,
    });
    expect(page1.total).toBe(54);
    expect(page1.totalPages).toBe(2);
    expect(page1.rows).toHaveLength(50);
    expect(page1.rows.slice(0, 2).map((r) => r.title)).toEqual([
      `Late B ${token}`,
      `Late A ${token}`,
    ]);
    expect(page1.rows[0].effectiveStatus).toBe('overdue');

    const page2 = await getAssignmentsList(
      fx.teacherA.id,
      'teacher',
      params({ tab: 'open', page: '9' })
    );
    expect(page2.page).toBe(2);
    expect(page2.rows).toHaveLength(4);
    const seen = new Set([...page1.rows, ...page2.rows].map((r) => r.id));
    expect(seen.size).toBe(54);
  });

  it('filters by tab, status and an escaped title search', async () => {
    await actAs(fx.teacherA);
    const done = await getAssignmentsList(fx.teacherA.id, 'teacher', params({ tab: 'completed' }));
    expect(done.rows.map((r) => r.title)).toEqual([`Done 100% ${token}`]);
    expect(done.rows[0].studentName).not.toBeUndefined();

    const late = await getAssignmentsList(fx.teacherA.id, 'teacher', params({ status: 'overdue' }));
    expect(late.total).toBe(2);

    const search = await getAssignmentsList(fx.teacherA.id, 'teacher', params({ q: '100%' }));
    expect(search.rows.map((r) => r.title)).toEqual([`Done 100% ${token}`]);
    expect(search.counts.all).toBe(1);
  });

  it('sorts by title in either direction', async () => {
    await actAs(fx.teacherA);
    const desc = await getAssignmentsList(
      fx.teacherA.id,
      'teacher',
      params({ sort: 'title', dir: 'desc', tab: 'open' })
    );
    expect(desc.rows[0].title).toBe(`Open 51 ${token}`);
  });

  it("never shows another teacher's assignments", async () => {
    await actAs(fx.teacherB);
    const own = await getAssignmentsList(fx.teacherB.id, 'teacher', params());
    expect(own.rows.map((r) => r.title)).toEqual([`Other teacher ${token}`]);

    // Admin scope applies no teacher filter: RLS alone still hides A's rows.
    const unscoped = await getAssignmentsList(fx.teacherB.id, 'admin', params());
    expect(unscoped.rows.every((r) => r.teacherId === fx.teacherB.id)).toBe(true);
  });

  it('keeps a student to their own rows, whatever student filter is passed', async () => {
    await actAs(fx.studentA1);
    const list = await getAssignmentsList(
      fx.studentA1.id,
      'student',
      params({ student: fx.studentB1.id })
    );
    expect(list.counts.all).toBe(56);
    expect(list.rows.every((r) => r.studentId === fx.studentA1.id)).toBe(true);
  });

  it('returns nothing to an anonymous caller', async () => {
    actAsAnonymous();
    const list = await getAssignmentsList(fx.teacherA.id, 'teacher', params());
    expect(list.total).toBe(0);
    expect(list.rows).toEqual([]);
  });
});
