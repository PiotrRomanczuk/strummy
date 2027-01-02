/**
 * The admin's list of teacher leads on the real database: pages, order, count,
 * the unhandled filter and the columns of a row. Leads are contact details of
 * people without an account, so everybody but an admin gets an empty page.
 * Writing a lead and the table itself: lib/testing/rls/__tests__/teacher-leads.rls.test.ts.
 *
 * @see lib/services/teacher-leads-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { logger } from '@/lib/logger';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
} from '@/lib/testing/rls';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';

import { getTeacherLeads } from './teacher-leads-queries';

type Account = Awaited<ReturnType<typeof createRlsUser>>;
type Who = 'admin' | 'teacherA' | 'teacherB' | 'student' | 'parent';

describeIfRls('getTeacherLeads — pages of leads, for an admin only', () => {
  const service = createServiceClient();
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const people = {} as Record<Who, Account>;
  /** Lead ids by the day of May 2026 they came in. */
  const leads: Record<number, string> = {};

  const lead = async (dayOfMay: number, status: string, row: Record<string, unknown> = {}) => {
    leads[dayOfMay] = await seedRow(service, 'teacher_leads', {
      full_name: `Lead ${dayOfMay}`,
      email: `lead-list-${dayOfMay}-${token}@example.com`,
      created_at: `2026-05-0${dayOfMay}T10:00:00Z`,
      status,
      ...row,
    });
  };
  /** One page, as if the leads of this suite were the only ones. */
  const page = (from: number, to: number, isUnhandledOnly = false) =>
    withOnlyRows('teacher_leads', Object.values(leads), () =>
      getTeacherLeads({ from, to, isUnhandledOnly })
    );
  const daysOn = async (...query: Parameters<typeof page>) => {
    const { leads: rows, count } = await page(...query);
    return { days: rows.map((row) => Number(row.created_at.slice(8, 10))), count };
  };

  beforeAll(async () => {
    const make = async (who: Who, role: 'admin' | 'teacher' | 'student', row = {}) => {
      people[who] = await createRlsUser(service, role, `lead-list-${who}`.toLowerCase(), row);
    };
    await make('admin', 'admin');
    await make('teacherA', 'teacher');
    await make('teacherB', 'teacher');
    await make('student', 'student');
    await make('parent', 'student', { is_student: false, is_parent: true });
    // Not in date order, so the order comes from the query.
    await lead(3, 'new');
    await lead(1, 'new');
    await lead(5, 'contacted', {
      full_name: 'Anna Testowa',
      phone: '+48 500 000 000',
      preferred_time: 'wtorek po 18',
      locale: 'pl',
      source: 'facebook',
      biggest_pain: 'Free text of the lead',
      admin_notes: 'Note of the owner',
    });
    await lead(2, 'declined');
    await lead(4, 'new');
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    const { error } = await service.from('teacher_leads').delete().in('id', Object.values(leads));
    if (error) failures.push(`teacher_leads: ${error.message}`);
    for (const { userId } of Object.values(people)) {
      const removed = await service.auth.admin.deleteUser(userId);
      if (removed.error) failures.push(`deleteUser: ${removed.error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  afterEach(() => jest.restoreAllMocks());

  it('gives an admin one page at a time, newest first, with the count of all', async () => {
    await actAs(people.admin);
    expect(await daysOn(0, 1)).toEqual({ days: [5, 4], count: 5 });
    expect(await daysOn(2, 3)).toEqual({ days: [3, 2], count: 5 });
    expect(await daysOn(4, 5)).toEqual({ days: [1], count: 5 });
  });

  it('pages and counts only the leads nobody has answered when asked to', async () => {
    await actAs(people.admin);
    expect(await daysOn(0, 1, true)).toEqual({ days: [4, 3], count: 3 });
    expect(await daysOn(2, 3, true)).toEqual({ days: [1], count: 3 });
  });

  it('shows contact details and triage, not the free-text answers nor the notes', async () => {
    await actAs(people.admin);
    const { leads: rows } = await page(0, 1);
    expect(rows).toEqual([
      {
        id: leads[5],
        created_at: '2026-05-05T10:00:00+00:00',
        full_name: 'Anna Testowa',
        email: `lead-list-5-${token}@example.com`,
        phone: '+48 500 000 000',
        preferred_time: 'wtorek po 18',
        locale: 'pl',
        source: 'facebook',
        status: 'contacted',
      },
      {
        id: leads[4],
        created_at: '2026-05-04T10:00:00+00:00',
        full_name: 'Lead 4',
        email: `lead-list-4-${token}@example.com`,
        phone: null,
        preferred_time: null,
        locale: null,
        source: null,
        status: 'new',
      },
    ]);
  });

  // The database refuses a range past the end, and the refusal is read as "no leads at all".
  it.failing('keeps the count on a page past the last one', async () => {
    await actAs(people.admin);
    expect(await daysOn(10, 11)).toEqual({ days: [], count: 5 });
  });

  // A failed read answers with an empty page too, so each check also looks at the log.
  it.each(['teacherA', 'teacherB', 'student', 'parent'] as const)(
    'gives %s an empty page, without the number of leads',
    async (who) => {
      const logError = jest.spyOn(logger, 'error');
      await actAs(people[who]);
      expect(await page(0, 9)).toEqual({ leads: [], count: 0 });
      expect(logError).not.toHaveBeenCalled();
    }
  );

  it('gives a visitor an empty page, because the database refuses the read', async () => {
    const logError = jest.spyOn(logger, 'error').mockImplementation(() => {});
    actAsAnonymous();
    expect(await page(0, 9)).toEqual({ leads: [], count: 0 });
    expect(logError.mock.calls).toEqual([
      ['[teacher-leads] list failed', { message: 'permission denied for table teacher_leads' }],
    ]);
  });
});
