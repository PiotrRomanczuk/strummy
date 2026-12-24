/**
 * Two tables closed to every session, an admin's included:
 *   - `user_roles`: retired, roles are flags on `profiles`. It has no policy;
 *   - `auth_rate_limits`: the counters of the sign-in limits, kept by
 *     lib/auth/rate-limiter.ts. Its one policy is for the service role.
 *
 * The seeded row is about student A1, by profile id in `user_roles` (the
 * PROFILE id, so `.id`, never `.userId`) and by e-mail address in
 * `auth_rate_limits`. The callers are the ones a too wide policy would let in
 * first: the person the row is about, their teacher and an admin.
 *
 * A refused UPDATE or DELETE is not an error under RLS, it matches no rows, so
 * every refusal ends by reading the rows back with the service client. Each
 * test gets a fresh row: a refusal that stops working fails its own case, not
 * the ones after it. The leak check watches neither table, so afterEach
 * deletes every row and throws when it cannot.
 */

import {
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

/**
 * `key` is the column that says who a row is about and `keyOf` its value for
 * one account, unique to this run. `seeded` is what the stored row holds,
 * `wanted` what every caller tries to write: in `user_roles`, the admin role.
 */
const TABLES = [
  {
    table: 'user_roles',
    key: 'profile_id',
    keyOf: (user: SeededUser) => user.id,
    seeded: { role: 'student' },
    wanted: { role: 'admin' },
  },
  {
    table: 'auth_rate_limits',
    key: 'identifier',
    keyOf: (user: SeededUser) => user.email,
    seeded: { operation: 'login' },
    wanted: { operation: 'signup' },
  },
];

/** No row came back. An error is fine only as "permission denied", not as a broken query. */
function expectNoRows(result: { data: unknown[] | null; error: { code: string } | null }) {
  if (result.error) expect(result.error.code).toBe('42501');
  expect(result.data ?? []).toEqual([]);
}

describeIfRls('user_roles and auth_rate_limits are closed to every session', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  const CALLERS: [string, () => SeededUser][] = [
    ['the student', () => fx.studentA1],
    ['their teacher', () => fx.teacherA],
    ['an admin', () => admin],
  ];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'closed-tables');
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe.each(TABLES)('$table', ({ table, key, keyOf, seeded, wanted }) => {
    /** Student A1's row, as stored. */
    let row: { id: string };

    // Every row made here is about one of the callers, a forged one included.
    const keys = () => CALLERS.map(([, caller]) => keyOf(caller()));
    const storedRows = () => fx.service.from(table).select('*').in(key, keys());

    beforeEach(async () => {
      const { data, error } = await fx.service
        .from(table)
        .insert({ [key]: keyOf(fx.studentA1), ...seeded })
        .select('*')
        .single();
      if (error) throw new Error(`seed ${table} failed: ${error.message}`);
      row = data;
    });

    afterEach(async () => {
      if (!admin) return; // beforeAll failed: nothing was seeded
      const { error } = await fx.service.from(table).delete().in(key, keys());
      if (error) throw new Error(`cleanup ${table} failed: ${error.message}`);
    });

    /** The seeded row is there, unchanged, and nobody added another. */
    const expectUntouched = async () => {
      const { data, error } = await storedRows();
      expect(error).toBeNull();
      expect(data).toEqual([row]);
    };

    // Unfiltered, so this is about every row, not only the seeded one. Ids only: a
    // failure prints what came back, and CI logs are public.
    it.each(CALLERS)('%s reads nothing', async (_who, caller) => {
      expectNoRows(await caller().client.from(table).select('id').limit(1));
      await expectUntouched();
    });

    // Sent without .select(): reading the new row back is refused for want of a
    // SELECT policy with the same code, so a too wide INSERT policy would go unnoticed.
    it.each(CALLERS)('%s cannot add a row about themselves', async (_who, caller) => {
      const { client } = caller();
      const { error } = await client.from(table).insert({ [key]: keyOf(caller()), ...wanted });
      expect(error?.code).toBe('42501');
      await expectUntouched();
    });

    it.each(CALLERS)('%s cannot change the row', async (_who, caller) => {
      const { client } = caller();
      expectNoRows(await client.from(table).update(wanted).eq('id', row.id).select('id'));
      await expectUntouched();
    });

    it.each(CALLERS)('%s cannot delete the row', async (_who, caller) => {
      expectNoRows(await caller().client.from(table).delete().eq('id', row.id).select('id'));
      await expectUntouched();
    });

    // The same requests as above, so the refusals are about the caller, not the request.
    it('the service role adds, changes and deletes a row', async () => {
      const added = { [key]: keyOf(fx.teacherA), ...wanted };
      expect((await fx.service.from(table).insert(added)).error).toBeNull();
      const changed = await fx.service.from(table).update(wanted).eq('id', row.id).select('*');
      expect(changed.data).toEqual([{ ...row, ...wanted }]);
      const deleted = await fx.service.from(table).delete().eq('id', row.id).select('id');
      expect(deleted.data).toEqual([{ id: row.id }]);
      expect((await storedRows()).data).toEqual([expect.objectContaining(added)]);
    });
  });
});
