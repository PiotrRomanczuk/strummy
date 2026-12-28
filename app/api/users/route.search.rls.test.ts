/**
 * GET /api/users?search= on the real database: filter characters in the term
 * are plain text, so a search can neither fail the query nor add a condition
 * of its own to the `or()` filter (an admin lists every profile, so a widened
 * filter would show).
 *
 * @see app/api/users/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { createSignedInRlsUser, type SeededUser } from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET } from './route';

type UserList = { data?: { id: string; full_name: string | null }[]; error?: string };

describeIfRls('GET /api/users?search= — filter characters on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  const token = `srch${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const names = [`Ann Percent ${token}`, `Bob Comma ${token}`];
  const created: string[] = [];

  const search = async (term: string) => {
    const { status, json } = await readResponse<UserList>(
      await GET(apiRequest(`/api/users?limit=200&search=${encodeURIComponent(term)}`))
    );
    return { status, names: (json.data ?? []).map((user) => user.full_name), error: json.error };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `users-search`, {
      is_development: false,
    });
    for (const full_name of names) {
      const { data, error } = await fx.service
        .from('profiles')
        .insert({
          id: crypto.randomUUID(),
          email: `shadow_${crypto.randomUUID()}@placeholder.com`,
          full_name,
          is_student: true,
          is_shadow: true,
        })
        .select('id')
        .single();
      if (error || !data) throw new Error(`seed profile failed: ${error?.message}`);
      created.push(data.id);
    }
    await actAs(admin);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (created.length > 0) await fx.service.from('profiles').delete().in('id', created);
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('finds the profiles that carry the token, and only those', async () => {
    const result = await search(token);
    expect(result.status).toBe(200);
    expect([...result.names].sort()).toEqual([...names].sort());
  });

  it.each(['%', '_', '*', ',', '(', ')', '\\', '"', "'", '%,', '")'])(
    'answers 200 to the term %p (it is not a wildcard and does not break the filter)',
    async (term) => {
      expect((await search(term)).status).toBe(200);
    }
  );

  it('does not let a term add a condition: a comma-and-column suffix finds nothing', async () => {
    const result = await search(`zzz-no-such-name-${token}%,id.gt.0`);
    expect(result.status).toBe(200);
    expect(result.names).toEqual([]);
  });

  it('does not let a term close the filter and widen it', async () => {
    const result = await search(`${token}"),is_student.eq.true,full_name.ilike.("%`);
    expect(result.status).toBe(200);
    expect(result.names).toEqual([]);
  });

  it('does not treat %, _ or * in the term as "any text": no name contains them', async () => {
    for (const wildcard of ['%', '_', '*']) {
      expect((await search(`Ann${wildcard}Percent ${token}`)).names).toEqual([]);
    }
    expect((await search(`Ann Percent ${token}`)).names).toEqual([names[0]]);
  });
});
