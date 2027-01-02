/**
 * The filters, the order and the pages of the users list, on the real database.
 * The list holds the admin who reads it and six students' cards without an
 * account that differ in one thing each; a token in their names keeps every
 * other profile of the shared database out of the answer. Two more sets of cards
 * try the filters together: one for the admin, one for a teacher, who is limited
 * to their own students.
 *
 * @see lib/services/users-list-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  rlsRunId,
  seedRow,
  signInAs,
  updateRow,
} from '@/lib/testing/rls';
import { getUsersPage, type UserListFilters } from './users-list-queries';

const PLAIN = {
  // The database allows a profile without an account only as a shadow.
  is_shadow: true,
  is_teacher: false,
  is_student: false,
  is_parent: false,
  is_active: true,
  student_status: 'active',
};
const CARDS: Record<string, Partial<typeof PLAIN>> = {
  plain: {},
  teacher: { is_teacher: true },
  student: { is_student: true },
  parent: { is_parent: true },
  archived: { student_status: 'archived' },
  inactive: { is_active: false },
};
const EVERYBODY = ['admin', ...Object.keys(CARDS)];
/**
 * The place of each card's id among the sorted ids. The first two cards have a
 * moment of their own, the newest with the highest id; the other four share one
 * and are not inserted in the order of their ids.
 */
const ID_RANKS = [5, 4, 2, 0, 3, 1];
const OWN_MOMENT = 2;

/** What the admin asks for at once; every card but the first differs in one thing. */
const ALL_FILTERS = { role: 'student', studentStatus: 'archived', active: 'false' };
const COMBINED_CARDS: Record<string, { card?: Partial<typeof PLAIN>; name?: string }> = {
  wanted: {},
  named: { name: 'another name' },
  role: { card: { is_student: false } },
  status: { card: { student_status: 'active' } },
  active: { card: { is_active: true } },
};

/** What a teacher asks for; every card below but the first differs in one thing. */
const ASKED = { is_student: true, student_status: 'archived' };
const TEACHER_CARDS: Record<string, { card?: Partial<typeof PLAIN>; name?: string; of?: 'B' }> = {
  wanted: {},
  named: { name: 'another name' },
  active: { card: { student_status: 'active' } },
  foreign: { of: 'B' },
};
const without = (name: string) => EVERYBODY.filter((who) => who !== name);

describeIfRls('users list — filters, order and pages', () => {
  const service = createServiceClient();
  const token = `${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  const nameOf = (who: string) => `RLS filter ${token} ${who}`;
  const emailOf = (who: string) => `rls-filter-${who}-${token}@${RLS_EMAIL_DOMAIN}`;
  const sortedIds = ID_RANKS.map(() => crypto.randomUUID()).sort();
  const cardIds = ID_RANKS.map((rank) => sortedIds[rank]);
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  const page = (filters: UserListFilters = {}, number = 1, size = 50) => {
    const scope = { profileId: admin.id, isAdmin: true, isTeacher: false, isStudent: false };
    return getUsersPage(scope, { search: `filter ${token}`, ...filters }, number, size);
  };
  /** Sorted by name; the order of the list has a test of its own. */
  const names = async (filters: UserListFilters) =>
    (await page(filters)).users.map((user) => user.fullName?.split(' ').pop()).sort();

  beforeAll(async () => {
    admin = await createRlsUser(service, 'admin', `filters-${token}`, {
      full_name: nameOf('admin'),
      student_status: 'active',
    });
    for (const [index, who] of Object.keys(CARDS).entries()) {
      await seedRow(service, 'profiles', {
        ...PLAIN,
        ...CARDS[who],
        id: cardIds[index],
        full_name: nameOf(who),
        email: emailOf(who),
        created_at: new Date(Date.UTC(2026, 0, 20 - Math.min(index, OWN_MOMENT))).toISOString(),
      });
    }
    await actAs(admin);
  }, 60_000);

  afterAll(async () => {
    const failed: string[] = [];
    const { error } = await service.from('profiles').delete().in('id', cardIds);
    if (error) failed.push(`profiles: ${error.message}`);
    if (admin) {
      const account = await service.auth.admin.deleteUser(admin.userId);
      if (account.error) failed.push(`account: ${account.error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it.each<[string, UserListFilters, string[]]>([
    ['role=admin', { role: 'admin' }, ['admin']],
    ['role=teacher', { role: 'teacher' }, ['teacher']],
    ['role=student', { role: 'student' }, ['student']],
    ['role=parent', { role: 'parent' }, ['parent']],
    ['role=shadow', { role: 'shadow' }, without('admin')],
    ['studentStatus=archived', { studentStatus: 'archived' }, ['archived']],
    ['active=true', { active: 'true' }, without('inactive')],
    ['active=false', { active: 'false' }, ['inactive']],
    ['no filter', {}, EVERYBODY],
    ['an unknown role', { role: 'nobody' }, EVERYBODY],
    ['studentStatus=all', { studentStatus: 'all' }, EVERYBODY],
    ['a malformed active', { active: 'yes' }, EVERYBODY],
  ])('%s', async (_case, filters, expected) => {
    expect(await names(filters)).toEqual([...expected].sort());
  });

  it('search looks in the e-mail as well', async () => {
    expect(await names({ search: emailOf('teacher') })).toEqual(['teacher']);
  });

  it('newest first, and by id within one moment, across pages', async () => {
    const ofOneMoment = cardIds.slice(OWN_MOMENT).sort();
    const expected = [admin.id, ...cardIds.slice(0, OWN_MOMENT), ...ofOneMoment];
    const pages = [await page({}, 1, 3), await page({}, 2, 3), await page({}, 3, 3)];

    expect(pages.flatMap(({ users }) => users.map((user) => user.id))).toEqual(expected);
    expect(pages.map(({ users, total }) => [users.length, total])).toEqual([
      [3, 7],
      [3, 7],
      [1, 7],
    ]);
  });

  describe('the search and every filter at once', () => {
    const ids = new Map<string, string>();
    const search = `combined ${token}`;

    beforeAll(async () => {
      for (const [who, { card, name }] of Object.entries(COMBINED_CARDS)) {
        const id = await seedRow(service, 'profiles', {
          ...PLAIN,
          is_student: true,
          student_status: 'archived',
          is_active: false,
          ...card,
          full_name: `RLS ${name ?? search} ${who}`,
          email: `rls-combined-${who}-${token}@${RLS_EMAIL_DOMAIN}`,
        });
        ids.set(who, id);
      }
    }, 60_000);

    afterAll(async () => {
      const { error } = await service
        .from('profiles')
        .delete()
        .in('id', [...ids.values()]);
      if (error) throw new Error(`cleanup failed: profiles: ${error.message}`);
    }, 60_000);

    it('an admin finds only the card that matches all of them', async () => {
      const { users, total } = await page({ search, ...ALL_FILTERS });

      expect(users.map((user) => user.id)).toEqual([ids.get('wanted')]);
      expect(total).toBe(1);
    });
  });

  describe('a teacher', () => {
    const ids = new Map<string, string>();
    const teachers: Awaited<ReturnType<typeof createRlsUser>>[] = [];
    const search = `teacher ${token}`;

    beforeAll(async () => {
      for (const which of ['a', 'b']) {
        teachers.push(await createRlsUser(service, 'teacher', `filters-${which}-${token}`));
      }
      const [teacherA, teacherB] = teachers;
      for (const [who, { card, name, of }] of Object.entries(TEACHER_CARDS)) {
        const id = await seedRow(service, 'profiles', {
          ...PLAIN,
          ...ASKED,
          ...card,
          full_name: `RLS ${name ?? search} ${who}`,
          email: `rls-of-teacher-${who}-${token}@${RLS_EMAIL_DOMAIN}`,
        });
        ids.set(who, id);
        const pair = { p_teacher_id: (of ? teacherB : teacherA).id, p_student_id: id };
        const link = await service.rpc('ensure_teacher_student_link', pair);
        if (link.error) throw new Error(`link failed: ${link.error.message}`);
      }
      // As a parent, teacher A may read the card of B's student: no policy hides it.
      await updateRow(service, 'profiles', teacherA.id, { is_parent: true });
      await updateRow(service, 'profiles', ids.get('foreign') ?? '', { parent_id: teacherA.id });
    }, 60_000);

    afterAll(async () => {
      const failed: string[] = [];
      const { error } = await service
        .from('profiles')
        .delete()
        .in('id', [...ids.values()]);
      if (error) failed.push(`profiles: ${error.message}`);
      for (const { userId } of teachers) {
        const account = await service.auth.admin.deleteUser(userId);
        if (account.error) failed.push(`account: ${account.error.message}`);
      }
      if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
    }, 60_000);

    it('finds only their own student who matches the search and the status', async () => {
      const [teacherA] = teachers;
      const client = await signInAs(teacherA.email, teacherA.password);
      const readable = await client
        .from('profiles')
        .select('id')
        .in('id', [...ids.values()]);
      expect(readable.data).toHaveLength(ids.size);

      await actAs(teacherA);
      const scope = { profileId: teacherA.id, isAdmin: false, isTeacher: true, isStudent: false };
      const filters = { search, role: 'student', studentStatus: 'archived', active: 'true' };
      const { users, total } = await getUsersPage(scope, filters);

      expect(users.map((user) => user.id)).toEqual([ids.get('wanted')]);
      expect(total).toBe(1);
    });
  });
});
