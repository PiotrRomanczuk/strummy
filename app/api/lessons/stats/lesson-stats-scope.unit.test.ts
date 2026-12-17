/**
 * @jest-environment node
 *
 * /api/lessons/stats/advanced and /daily read with the service role (API keys
 * have no session), so they scope by hand: a teacher sees only their own
 * lessons, an admin all, and deleted lessons count for nobody. The fake client
 * below applies the `eq` / `is` filters the route sends to a two-teacher table,
 * so a missing filter shows up as teacher B's data in teacher A's answer.
 */

import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { GET as getAdvanced } from './advanced/route';
import { GET as getDaily } from './daily/route';

type Row = Record<string, unknown>;

const recent = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const LESSONS: Row[] = [
  {
    id: 'a1',
    teacher_id: 'teacher-a',
    student_id: 'student-a',
    status: 'COMPLETED',
    scheduled_at: recent(10),
    deleted_at: null,
  },
  {
    id: 'a2',
    teacher_id: 'teacher-a',
    student_id: 'student-a',
    status: 'SCHEDULED',
    scheduled_at: recent(3),
    deleted_at: recent(1),
  },
  {
    id: 'b1',
    teacher_id: 'teacher-b',
    student_id: 'student-b',
    status: 'COMPLETED',
    scheduled_at: recent(5),
    deleted_at: null,
  },
];
const PROFILES: Row[] = [
  { id: 'student-a', full_name: 'Ala A', email: 'ala@a.test' },
  { id: 'student-b', full_name: 'Bartek B', email: 'bartek@b.test' },
];

function fakeTable(rows: Row[]) {
  let result = [...rows];
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    order: () => chain,
    gte: (col: string, v: string) => ((result = result.filter((r) => String(r[col]) >= v)), chain),
    eq: (col: string, v: unknown) => ((result = result.filter((r) => r[col] === v)), chain),
    is: (col: string, v: unknown) => ((result = result.filter((r) => r[col] === v)), chain),
    in: (col: string, vs: unknown[]) => (
      (result = result.filter((r) => vs.includes(r[col]))),
      chain
    ),
    then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: result, error: null }).then(ok),
  });
  return chain;
}

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => fakeTable(table === 'lessons' ? LESSONS : PROFILES),
  }),
}));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

let authed: AuthedProfile;
jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: (
    req: Request,
    _options: unknown,
    handler: (a: AuthedProfile, r: Request) => Promise<Response>
  ) => handler(authed, req),
}));

const as = (profileId: string, roles: Partial<AuthedProfile['roles']>): AuthedProfile => ({
  user: { id: `auth-${profileId}` } as AuthedProfile['user'],
  profileId,
  roles: { isAdmin: false, isTeacher: false, isStudent: false, ...roles },
  flags: { isParent: false, isDevelopment: false },
});

const req = (path: string) => new Request(`http://localhost/api/lessons/stats/${path}`);
const dailyTotal = (days: Array<{ value: number }>) => days.reduce((n, d) => n + d.value, 0);

describe('lesson stats — teacher isolation', () => {
  it("advanced: teacher A gets only A's non-deleted lessons and never B's student", async () => {
    authed = as('teacher-a', { isTeacher: true });
    const json = await (await getAdvanced(req('advanced'))).json();

    expect(json.overview.totalLessons).toBe(1);
    expect(JSON.stringify(json)).not.toContain('bartek@b.test');
    expect(json.studentLeaderboard).toEqual([
      expect.objectContaining({ email: 'ala@a.test', totalLessons: 1 }),
    ]);
  });

  it('advanced: an admin gets every teacher, still without deleted lessons', async () => {
    authed = as('admin-1', { isAdmin: true });
    const json = await (await getAdvanced(req('advanced'))).json();

    expect(json.overview.totalLessons).toBe(2);
    expect(json.overview.uniqueStudents).toBe(2);
  });

  it("daily: teacher A counts only A's non-deleted lessons", async () => {
    authed = as('teacher-a', { isTeacher: true });
    expect(dailyTotal(await (await getDaily(req('daily'))).json())).toBe(1);
  });

  it('daily: an admin counts every non-deleted lesson', async () => {
    authed = as('admin-1', { isAdmin: true });
    expect(dailyTotal(await (await getDaily(req('daily'))).json())).toBe(2);
  });

  it('both refuse a student', async () => {
    authed = as('student-a', { isStudent: true });
    expect((await getAdvanced(req('advanced'))).status).toBe(403);
    expect((await getDaily(req('daily'))).status).toBe(403);
  });
});
