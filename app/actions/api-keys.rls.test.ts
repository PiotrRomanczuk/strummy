/**
 * The API key actions on the real database: each account sees, makes and revokes
 * its own keys, and the key itself is shown once and never stored. Nothing in the
 * app calls these actions yet; the settings page uses /api/api-keys.
 *
 * @see app/actions/api-keys.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { hashApiKey } from '@/lib/api-keys';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { seedApiKey } from '@/lib/testing/rls/api-request';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { createApiKey, getApiKeys, revokeApiKey } from './api-keys';

const UNAUTHORIZED = { success: false, error: 'Unauthorized' };

describeIfRls('API key actions', () => {
  let fx: TwoTeacherFixture;
  const savedDemoWrites = process.env.DEMO_WRITES_ENABLED;

  const rowsOf = async (user: SeededUser) => {
    const { data, error } = await fx.service
      .from('api_keys')
      .select('*')
      .eq('user_id', user.userId);
    if (error) throw new Error(`read api_keys failed: ${error.message}`);
    return data;
  };
  const idsOf = async (user: SeededUser) => (await rowsOf(user)).map((row) => row.id);
  const clear = async () => {
    const owners = [fx.teacherA, fx.teacherB, fx.studentA1].map((user) => user.userId);
    const { error } = await fx.service.from('api_keys').delete().in('user_id', owners);
    if (error) throw new Error(`api key cleanup failed: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // studentA1 stays what a seeded account is: a demo account, which may not write.
    for (const user of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    delete process.env.DEMO_WRITES_ENABLED;
  }, 60_000);

  afterEach(clear);

  afterAll(async () => {
    if (savedDemoWrites !== undefined) process.env.DEMO_WRITES_ENABLED = savedDemoWrites;
    if (fx) await cleanUpAll(fx, [], clear);
  });

  it.each([
    ['listing', () => getApiKeys()],
    ['making', () => createApiKey('Phone')],
    ['revoking', () => revokeApiKey(crypto.randomUUID())],
  ])('refuses a visitor: %s', async (_what, call) => {
    await actAsAnonymous();
    expect(await call()).toEqual(UNAUTHORIZED);
  });

  it('a demo account can neither make nor revoke a key', async () => {
    const { id } = await seedApiKey(fx.service, fx.studentA1.userId, 'demo');
    await actAs(fx.studentA1);

    const refused = { success: false, error: TEST_ACCOUNT_MUTATION_ERROR };
    expect(await createApiKey('Phone')).toEqual(refused);
    expect(await revokeApiKey(id)).toEqual(refused);
    expect(await idsOf(fx.studentA1)).toEqual([id]);
  });

  describe('getApiKeys', () => {
    it("lists the caller's keys, the newest first, without their hashes", async () => {
      const older = await seedApiKey(fx.service, fx.teacherA.userId, 'older');
      const newer = await seedApiKey(fx.service, fx.teacherA.userId, 'newer');
      await seedApiKey(fx.service, fx.teacherB.userId, 'other');
      const at = (day: number) => ({ created_at: `2035-01-0${day}T10:00:00+00:00` });
      // The older one is written last, so the order is not the one the rows lie in.
      await updateRow(fx.service, 'api_keys', newer.id, at(2));
      await updateRow(fx.service, 'api_keys', older.id, at(1));
      await actAs(fx.teacherA);

      const key = { last_used_at: null, is_active: true };
      expect(await getApiKeys()).toEqual({
        success: true,
        data: [
          { id: newer.id, name: 'RLS newer key', ...at(2), ...key },
          { id: older.id, name: 'RLS older key', ...at(1), ...key },
        ],
      });
    });

    it('reports a failed read without its details', async () => {
      await actAs(fx.teacherA);
      expect(await withFailingRequest({ table: 'api_keys' }, getApiKeys)).toEqual({
        success: false,
        error: 'Failed to fetch API keys',
      });
    });
  });

  describe('createApiKey', () => {
    it('hands the key out once and stores only its hash, for the caller', async () => {
      await actAs(fx.teacherA);

      const { success, apiKey } = await createApiKey('Phone');

      expect(success).toBe(true);
      expect(apiKey).toMatch(/^gcrm_\w{20,}$/);
      const rows = await rowsOf(fx.teacherA);
      expect(rows).toEqual([
        expect.objectContaining({
          name: 'Phone',
          key_hash: hashApiKey(apiKey!),
          is_active: true,
        }),
      ]);
      expect(JSON.stringify(rows)).not.toContain(apiKey);
    });

    it('hands out no key when it could not be stored', async () => {
      await actAs(fx.teacherA);
      const answer = await withFailingRequest({ method: 'POST', table: 'api_keys' }, () =>
        createApiKey('Phone')
      );
      expect(answer).toEqual({ success: false, error: 'Failed to create API key' });
      expect(await rowsOf(fx.teacherA)).toEqual([]);
    });
  });

  describe('revokeApiKey', () => {
    it("deletes that key of the caller and leaves the caller's other key", async () => {
      const gone = await seedApiKey(fx.service, fx.teacherA.userId, 'gone');
      const kept = await seedApiKey(fx.service, fx.teacherA.userId, 'kept');
      await actAs(fx.teacherA);

      expect(await revokeApiKey(gone.id)).toEqual({ success: true });
      expect(await idsOf(fx.teacherA)).toEqual([kept.id]);
    });

    it("leaves another teacher's key as it was", async () => {
      const { id } = await seedApiKey(fx.service, fx.teacherB.userId, 'other');
      const before = await rowsOf(fx.teacherB);
      await actAs(fx.teacherA);

      await revokeApiKey(id);
      expect(await rowsOf(fx.teacherB)).toEqual(before);
    });

    // Known fault: a delete that reaches no row is no error, so the action says it was revoked.
    // Drop `.failing` once the action looks at what it deleted.
    it.failing("does not say that another teacher's key was revoked", async () => {
      const { id } = await seedApiKey(fx.service, fx.teacherB.userId, 'other');
      await actAs(fx.teacherA);
      expect(await revokeApiKey(id)).toMatchObject({ success: false });
    });

    it('reports a failed delete without its details', async () => {
      const { id } = await seedApiKey(fx.service, fx.teacherA.userId, 'stays');
      await actAs(fx.teacherA);
      const answer = await withFailingRequest({ method: 'DELETE', table: 'api_keys' }, () =>
        revokeApiKey(id)
      );
      expect(answer).toEqual({ success: false, error: 'Failed to revoke API key' });
      expect(await idsOf(fx.teacherA)).toEqual([id]);
    });
  });
});
